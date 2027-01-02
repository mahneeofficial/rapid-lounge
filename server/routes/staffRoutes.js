import express from 'express';
import axios from 'axios';
import { verifySecret, signSessionToken } from '../../security.js';
import { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ACTIVE_SESSION_WINDOW_MS, sbHeaders } from '../config.js';
import { pushAuditLog, loginLimiter, checkLockout, recordFail, clearLockout } from '../store.js';
import { requireStaffAuth } from '../middleware.js';
import { sendPushNotifications } from './pushRoutes.js';

const router = express.Router();
const smallJson = express.json({ limit: '100kb' });
const GATE_ROLES = new Set(['admin', 'bouncer', 'waiter', 'cashier']);
const CASHIER_ROLES = new Set(['admin', 'cashier']);
const KDS_MANAGE_ROLES = new Set(['admin', 'bartender']);
const KITCHEN_ROLES = new Set(['admin', 'chef']);
const ALLOWED_ISSUE_CATEGORIES = new Set([
  'General',
  'Equipment / Maintenance',
  'Low Stock',
  'Customer Issue',
  'Payment Issue',
]);

function parseOrderItems(unitBooked = '') {
  const cleaned = String(unitBooked || '').replace(/\s*\[CASH:[^\]]+\]/gi, '').trim();
  const match = cleaned.match(/\[(.*)\]$/);
  if (!match) return [];
  return match[1]
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const qtyMatch = part.match(/^(\d+)\s*x\s+(.+)$/i);
      if (qtyMatch) {
        return { qty: Math.max(1, parseInt(qtyMatch[1], 10) || 1), name: qtyMatch[2].trim() };
      }
      return { qty: 1, name: part };
    });
}

async function decrementStockForOrder(existingOrder, staffName) {
  const parsedItems = parseOrderItems(existingOrder.unit_booked);
  if (parsedItems.length === 0) return [];

  const { data: menuRows } = await axios.get(
    `${SUPABASE_URL}/rest/v1/menu_items?select=id,name,stock_quantity,is_available&limit=500`,
    { headers: sbHeaders(), timeout: 8000 }
  );
  const catalog = Array.isArray(menuRows) ? menuRows : [];
  const byName = new Map(catalog.map((m) => [String(m.name || '').trim().toLowerCase(), m]));

  const decremented = [];
  for (const item of parsedItems) {
    const match = byName.get(item.name.toLowerCase());
    if (!match || match.stock_quantity === null || match.stock_quantity === undefined) continue;

    const currentStock = Math.max(0, Number(match.stock_quantity) || 0);
    const nextStock = Math.max(0, currentStock - item.qty);
    const nextAvailable = nextStock > 0 ? match.is_available !== false : false;

    await axios.patch(
      `${SUPABASE_URL}/rest/v1/menu_items?id=eq.${encodeURIComponent(match.id)}`,
      { stock_quantity: nextStock, is_available: nextAvailable },
      { headers: sbHeaders(), timeout: 8000 }
    );

    decremented.push({
      id: match.id,
      name: match.name,
      qty: item.qty,
      from: currentStock,
      to: nextStock,
      markedSoldOut: nextStock === 0,
    });
  }

  if (decremented.length > 0) {
    pushAuditLog({
      event: 'AUTO_STOCK_DECREMENT',
      ticketCode: existingOrder.ticket_code,
      staff: staffName,
      items: decremented,
      timestamp: new Date().toISOString(),
    });
  }
  return decremented;
}

router.get('/api/staff/me', requireStaffAuth, (req, res) => res.json({ staff: req.staff }));

// Verified staff issue / feedback submission (prevents spoofing staff_name/role)
router.post('/api/staff/issues', requireStaffAuth, smallJson, async (req, res) => {
  const message = String(req.body?.message || '').trim().slice(0, 600);
  const rawCategory = String(req.body?.category || 'General').trim();
  const category = ALLOWED_ISSUE_CATEGORIES.has(rawCategory) ? rawCategory : 'General';

  if (!message) {
    return res.status(400).json({ error: 'Please type a short message for the manager.' });
  }

  try {
    const { data } = await axios.post(
      `${SUPABASE_URL}/rest/v1/staff_issues`,
      [
        {
          staff_name: String(req.staff?.name || 'Staff').slice(0, 80),
          staff_badge: String(req.staff?.badge || '').slice(0, 60),
          staff_role: String(req.staff?.role || 'waiter').slice(0, 30),
          category,
          message,
          status: 'open',
        },
      ],
      { headers: { ...sbHeaders(), Prefer: 'return=representation' }, timeout: 10000 }
    );
    pushAuditLog({
      event: 'STAFF_ISSUE_SUBMITTED',
      name: req.staff?.name,
      role: req.staff?.role,
      category,
      timestamp: new Date().toISOString(),
    });
    res.json({ ok: true, data });
  } catch (error) {
    res.status(500).json({ error: error.response?.data?.message || 'Could not send report.' });
  }
});

// Kitchen Manager console data (works with Chef Bearer token or Admin token under RLS)
router.get('/api/staff/kitchen-data', requireStaffAuth, async (req, res) => {
  const role = String(req.staff?.role || '').toLowerCase();
  if (!KITCHEN_ROLES.has(role)) {
    return res.status(403).json({ error: 'Only Kitchen Manager or Admin accounts can access Kitchen Inventory.' });
  }
  const rawDate = String(req.query?.date || '').trim();
  const selectedDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
    ? rawDate
    : new Date().toISOString().slice(0, 10);

  try {
    const [menuRes, logRes, ordersRes] = await Promise.all([
      axios.get(`${SUPABASE_URL}/rest/v1/menu_items?select=*&order=name.asc`, {
        headers: sbHeaders(),
        timeout: 10000,
      }),
      axios.get(
        `${SUPABASE_URL}/rest/v1/kitchen_logs?log_date=eq.${encodeURIComponent(selectedDate)}&select=*`,
        { headers: sbHeaders(), timeout: 10000 }
      ),
      axios.get(
        `${SUPABASE_URL}/rest/v1/orders?select=unit_booked,status,created_at&order=id.desc&limit=500`,
        { headers: sbHeaders(), timeout: 10000 }
      ),
    ]);
    res.json({
      menu_items: Array.isArray(menuRes.data) ? menuRes.data : [],
      kitchen_logs: Array.isArray(logRes.data) ? logRes.data : [],
      orders: Array.isArray(ordersRes.data) ? ordersRes.data : [],
    });
  } catch {
    res.status(500).json({ error: 'Failed to load kitchen & bar sheet.' });
  }
});

router.post('/api/staff/kitchen-logs', requireStaffAuth, smallJson, async (req, res) => {
  const role = String(req.staff?.role || '').toLowerCase();
  if (!KITCHEN_ROLES.has(role)) {
    return res.status(403).json({ error: 'Only Kitchen Manager or Admin accounts can save Kitchen Inventory.' });
  }
  const entries = Array.isArray(req.body?.entries) ? req.body.entries : [];
  if (entries.length === 0) {
    return res.status(400).json({ error: 'No kitchen log entries provided.' });
  }

  try {
    const savedIds = {};
    const nowIso = new Date().toISOString();
    await Promise.all(
      entries.map(async (item) => {
        const menuItemId = Number(item?.menu_item_id);
        const existingId = item?.id ? Number(item.id) : null;
        if (!Number.isFinite(menuItemId) || menuItemId <= 0) return;

        const payload = {
          log_date: String(item.log_date || '').slice(0, 10),
          menu_item_id: menuItemId,
          name: String(item.name || '').slice(0, 120),
          category: String(item.category || 'Kitchen / Bar').slice(0, 80),
          unit_cost: Math.max(0, Number(item.unit_cost) || 0),
          selling_price: Math.max(0, Number(item.selling_price) || 0),
          opening: Math.max(0, Number(item.opening) || 0),
          added: Math.max(0, Number(item.added) || 0),
          sold: Math.max(0, Number(item.sold) || 0),
          wasted: Math.max(0, Number(item.wasted) || 0),
          par_level: Math.max(0, Number(item.par_level) || 0),
          waste_reason: String(item.waste_reason || '').slice(0, 200),
          qc_passed: Boolean(item.qc_passed),
          qc_note: String(item.qc_note || '').slice(0, 200),
          updated_at: nowIso,
        };

        if (existingId && Number.isFinite(existingId)) {
          await axios.patch(
            `${SUPABASE_URL}/rest/v1/kitchen_logs?id=eq.${encodeURIComponent(existingId)}`,
            payload,
            { headers: sbHeaders(), timeout: 10000 }
          );
          savedIds[menuItemId] = existingId;
        } else {
          const { data } = await axios.post(
            `${SUPABASE_URL}/rest/v1/kitchen_logs`,
            payload,
            { headers: { ...sbHeaders(), Prefer: 'return=representation' }, timeout: 10000 }
          );
          const row = Array.isArray(data) ? data[0] : data;
          if (row?.id !== undefined) savedIds[menuItemId] = Number(row.id);
        }
      })
    );

    pushAuditLog({
      event: 'KITCHEN_LOG_SAVED',
      name: req.staff?.name,
      role,
      count: Object.keys(savedIds).length,
      timestamp: nowIso,
    });
    res.json({ ok: true, savedIds });
  } catch (error) {
    res.status(500).json({ error: error.response?.data?.message || 'Could not save kitchen & bar log.' });
  }
});

router.get('/api/staff/orders', requireStaffAuth, async (req, res) => {
  try {
    const { data } = await axios.get(`${SUPABASE_URL}/rest/v1/orders?select=*&order=id.desc&limit=100`, {
      headers: sbHeaders(),
      timeout: 10000,
    });
    res.json({ data: data || [] });
  } catch {
    res.status(500).json({ error: 'Failed to load orders.' });
  }
});

// Cashier Counter Desk data (works with Cashier Bearer token or Admin token under RLS)
router.get('/api/staff/cashier-data', requireStaffAuth, async (req, res) => {
  const role = String(req.staff?.role || '').toLowerCase();
  if (!CASHIER_ROLES.has(role)) {
    return res.status(403).json({ error: 'Only Cashier or Manager accounts can access the Cashier Desk.' });
  }
  try {
    const [ordersRes, handoversRes, blockedRes] = await Promise.all([
      axios.get(`${SUPABASE_URL}/rest/v1/orders?select=*&order=id.desc&limit=200`, {
        headers: sbHeaders(),
        timeout: 10000,
      }),
      axios.get(`${SUPABASE_URL}/rest/v1/cash_handovers?select=id,order_id`, {
        headers: sbHeaders(),
        timeout: 10000,
      }),
      axios.get(`${SUPABASE_URL}/rest/v1/blocked_phones?select=id,phone,reason`, {
        headers: sbHeaders(),
        timeout: 10000,
      }),
    ]);
    res.json({
      orders: Array.isArray(ordersRes.data) ? ordersRes.data : [],
      cash_handovers: Array.isArray(handoversRes.data) ? handoversRes.data : [],
      blocked_phones: Array.isArray(blockedRes.data) ? blockedRes.data : [],
    });
  } catch {
    res.status(500).json({ error: 'Failed to load cashier desk data.' });
  }
});

router.post('/api/staff/cash-handovers', requireStaffAuth, smallJson, async (req, res) => {
  const role = String(req.staff?.role || '').toLowerCase();
  if (!CASHIER_ROLES.has(role)) {
    return res.status(403).json({ error: 'Only Cashier or Manager accounts can record cash handovers.' });
  }
  const items = Array.isArray(req.body) ? req.body : req.body ? [req.body] : [];
  const payload = items
    .map((item) => ({
      order_id: Number(item?.order_id),
      received_at: typeof item?.received_at === 'string' ? item.received_at : new Date().toISOString(),
    }))
    .filter((item) => Number.isFinite(item.order_id) && item.order_id > 0);

  if (payload.length === 0) {
    return res.status(400).json({ error: 'Valid order_id is required.' });
  }

  try {
    const { data } = await axios.post(`${SUPABASE_URL}/rest/v1/cash_handovers`, payload, {
      headers: { ...sbHeaders(), Prefer: 'return=representation' },
      timeout: 10000,
    });
    pushAuditLog({
      event: 'CASH_HANDOVER_RECORDED',
      staff: req.staff.name,
      role,
      orderIds: payload.map((p) => p.order_id),
      timestamp: new Date().toISOString(),
    });
    res.json({ data: Array.isArray(data) ? data : data ? [data] : [] });
  } catch (error) {
    res.status(500).json({ error: error.response?.data?.message || 'Could not record cash handover.' });
  }
});

router.delete('/api/staff/cash-handovers/:id', requireStaffAuth, async (req, res) => {
  const role = String(req.staff?.role || '').toLowerCase();
  if (!CASHIER_ROLES.has(role)) {
    return res.status(403).json({ error: 'Only Cashier or Manager accounts can update cash handovers.' });
  }
  const id = String(req.params.id || '').trim();
  if (!id) return res.status(400).json({ error: 'Handover id is required.' });

  try {
    await axios.delete(`${SUPABASE_URL}/rest/v1/cash_handovers?id=eq.${encodeURIComponent(id)}`, {
      headers: sbHeaders(),
      timeout: 10000,
    });
    pushAuditLog({
      event: 'CASH_HANDOVER_REVERSED',
      staff: req.staff.name,
      role,
      handoverId: id,
      timestamp: new Date().toISOString(),
    });
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Could not reverse cash handover.' });
  }
});

// Bartender & KDS data (works with Bartender Bearer token or Admin token under RLS)
router.get('/api/staff/kds-data', requireStaffAuth, async (req, res) => {
  const role = String(req.staff?.role || '').toLowerCase();
  if (!KDS_MANAGE_ROLES.has(role)) {
    return res.status(403).json({ error: 'Only Bartender or Manager accounts can access KDS Command.' });
  }
  try {
    const [ordersRes, waitersRes, menuRes] = await Promise.all([
      axios.get(`${SUPABASE_URL}/rest/v1/orders?select=*&order=id.desc&limit=150`, {
        headers: sbHeaders(),
        timeout: 10000,
      }),
      axios.get(
        `${SUPABASE_URL}/rest/v1/waiters?select=id,name,badge,is_online,is_blocked&order=is_online.desc`,
        { headers: sbHeaders(), timeout: 10000 }
      ),
      axios.get(
        `${SUPABASE_URL}/rest/v1/menu_items?select=id,name,station,is_available&order=name.asc`,
        { headers: sbHeaders(), timeout: 10000 }
      ),
    ]);
    res.json({
      orders: Array.isArray(ordersRes.data) ? ordersRes.data : [],
      waiters: (Array.isArray(waitersRes.data) ? waitersRes.data : []).filter((w) => !w.is_blocked),
      menu_items: Array.isArray(menuRes.data) ? menuRes.data : [],
    });
  } catch {
    res.status(500).json({ error: 'Failed to load KDS queue.' });
  }
});

router.patch('/api/staff/menu-items/:id/availability', requireStaffAuth, smallJson, async (req, res) => {
  const role = String(req.staff?.role || '').toLowerCase();
  if (!KDS_MANAGE_ROLES.has(role)) {
    return res.status(403).json({ error: 'Only Bartender or Manager accounts can toggle 86 / Sold Out.' });
  }
  const id = String(req.params.id || '').trim();
  if (!id || typeof req.body?.is_available !== 'boolean') {
    return res.status(400).json({ error: 'Valid menu item id and is_available boolean are required.' });
  }
  try {
    const { data } = await axios.patch(
      `${SUPABASE_URL}/rest/v1/menu_items?id=eq.${encodeURIComponent(id)}`,
      { is_available: req.body.is_available },
      { headers: { ...sbHeaders(), Prefer: 'return=representation' }, timeout: 10000 }
    );
    pushAuditLog({
      event: 'KDS_86_TOGGLE',
      staff: req.staff.name,
      role,
      menuItemId: id,
      isAvailable: req.body.is_available,
      timestamp: new Date().toISOString(),
    });
    res.json({ data });
  } catch {
    res.status(500).json({ error: 'Could not update item availability.' });
  }
});

router.get('/api/staff/reservations', requireStaffAuth, async (req, res) => {
  const role = String(req.staff?.role || '').toLowerCase();
  if (!GATE_ROLES.has(role)) {
    return res.status(403).json({ error: 'Only Gate, Waiter, Cashier, or Manager accounts can view the guest list.' });
  }
  try {
    const { data } = await axios.get(
      `${SUPABASE_URL}/rest/v1/reservations?select=id,ticket_code,customer_name,phone,date,time,guests,unit_booked,total_amount,payment_status,status&order=id.desc&limit=80`,
      { headers: sbHeaders(), timeout: 10000 }
    );
    res.json({ data: Array.isArray(data) ? data : [] });
  } catch {
    res.status(500).json({ error: 'Failed to load guest list.' });
  }
});

router.get('/api/staff/verify-pass', requireStaffAuth, async (req, res) => {
  const role = String(req.staff?.role || '').toLowerCase();
  if (!GATE_ROLES.has(role)) {
    return res.status(403).json({ error: 'Only Gate, Waiter, Cashier, or Manager accounts can verify passes.' });
  }
  const query = String(req.query?.code || '').trim().toUpperCase().slice(0, 60);
  if (!query) return res.status(400).json({ error: 'Pass code or phone number is required.' });

  try {
    const { data: orderRows } = await axios.get(
      `${SUPABASE_URL}/rest/v1/orders?ticket_code=ilike.${encodeURIComponent(query)}&select=id,ticket_code,customer_name,unit_booked,status,is_redeemed,claimed_by,delivered_at&limit=1`,
      { headers: sbHeaders(), timeout: 8000 }
    );
    const order = Array.isArray(orderRows) ? orderRows[0] : null;
    if (order) return res.json({ kind: 'order', order });

    const { data: resByCodeRows } = await axios.get(
      `${SUPABASE_URL}/rest/v1/reservations?ticket_code=ilike.${encodeURIComponent(query)}&select=id,ticket_code,customer_name,phone,date,time,guests,unit_booked,total_amount,payment_status,status&limit=1`,
      { headers: sbHeaders(), timeout: 8000 }
    );
    let reservation = Array.isArray(resByCodeRows) ? resByCodeRows[0] : null;

    const digitsOnly = query.replace(/\D/g, '');
    if (!reservation && digitsOnly.length >= 9) {
      const { data: resByPhoneRows } = await axios.get(
        `${SUPABASE_URL}/rest/v1/reservations?phone=ilike.*${encodeURIComponent(digitsOnly.slice(-9))}*&select=id,ticket_code,customer_name,phone,date,time,guests,unit_booked,total_amount,payment_status,status&order=id.desc&limit=1`,
        { headers: sbHeaders(), timeout: 8000 }
      );
      reservation = Array.isArray(resByPhoneRows) ? resByPhoneRows[0] : null;
    }

    if (!reservation) return res.json({ kind: 'not_found' });
    return res.json({ kind: 'reservation', reservation });
  } catch {
    res.status(500).json({ error: 'Could not verify pass right now.' });
  }
});

router.post('/api/staff/reservations/:id/checkin', requireStaffAuth, smallJson, async (req, res) => {
  const role = String(req.staff?.role || '').toLowerCase();
  if (!GATE_ROLES.has(role)) {
    return res.status(403).json({ error: 'Only Gate, Waiter, Cashier, or Manager accounts can check in guests.' });
  }
  const id = String(req.params.id || '').trim();
  const mode = String(req.body?.mode || 'checkin').trim().toLowerCase();
  if (!id || !['checkin', 'sms_verified', 'cash_door'].includes(mode)) {
    return res.status(400).json({ error: 'Valid reservation id and check-in mode are required.' });
  }

  try {
    const { data: rows } = await axios.get(
      `${SUPABASE_URL}/rest/v1/reservations?id=eq.${encodeURIComponent(id)}&select=id,ticket_code,customer_name,total_amount,payment_status,status&limit=1`,
      { headers: sbHeaders(), timeout: 8000 }
    );
    const existing = Array.isArray(rows) ? rows[0] : null;
    if (!existing) return res.status(404).json({ error: 'Reservation not found.' });
    if (existing.status === 'Checked-In') {
      return res.status(409).json({
        error: `ALREADY CHECKED-IN: ${existing.ticket_code} (${existing.customer_name}) was already admitted!`,
      });
    }

    const timeStr = new Date().toLocaleTimeString('en-KE', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Africa/Nairobi',
    });
    const actor = req.staff?.name ? ` by ${req.staff.name}` : '';
    const amount = Number(existing.total_amount || 0).toLocaleString();

    const nextPaymentStatus =
      mode === 'cash_door'
        ? `CASH PAID AT DOOR (KES ${amount})${actor} at ${timeStr}`
        : mode === 'sms_verified'
        ? `SMS/Airtel Verified${actor} at ${timeStr} — ${existing.payment_status || 'Paid'}`
        : `${existing.payment_status || 'Confirmed'} (Checked-In${actor} at ${timeStr})`;

    const { data: updatedRows } = await axios.patch(
      `${SUPABASE_URL}/rest/v1/reservations?id=eq.${encodeURIComponent(id)}`,
      { status: 'Checked-In', payment_status: nextPaymentStatus },
      { headers: { ...sbHeaders(), Prefer: 'return=representation' }, timeout: 8000 }
    );

    pushAuditLog({
      event: mode === 'cash_door' ? 'GATE_CHECKIN_CASH_DOOR' : 'GATE_CHECKIN',
      name: req.staff?.name,
      role,
      reservationId: id,
      ticketCode: existing.ticket_code,
      mode,
      amount: Number(existing.total_amount || 0),
      timestamp: new Date().toISOString(),
    });

    res.json({
      ok: true,
      reservation: Array.isArray(updatedRows) ? updatedRows[0] : { ...existing, status: 'Checked-In', payment_status: nextPaymentStatus },
      payment_status: nextPaymentStatus,
    });
  } catch {
    res.status(500).json({ error: 'Could not update check-in status.' });
  }
});

router.patch('/api/staff/orders/:id', requireStaffAuth, smallJson, async (req, res) => {
  const id = String(req.params.id || '').trim();
  if (!id) return res.status(400).json({ error: 'Order id is required.' });
  const staffRole = String(req.staff.role || '').toLowerCase();
  const isAdmin = staffRole === 'admin';
  const isCashier = staffRole === 'cashier';
  const isBartender = staffRole === 'bartender';

  const allowed = {};
  if (typeof req.body?.claimed_by === 'string') {
    allowed.claimed_by =
      isAdmin || isBartender
        ? req.body.claimed_by.trim().slice(0, 60) || req.staff.name
        : req.staff.name;
  }
  if (typeof req.body?.status === 'string') allowed.status = req.body.status.slice(0, 120);
  if (typeof req.body?.is_redeemed === 'boolean') allowed.is_redeemed = req.body.is_redeemed;
  if (typeof req.body?.delivered_at === 'string') allowed.delivered_at = req.body.delivered_at.slice(0, 30);

  if (Object.keys(allowed).length === 0) {
    return res.status(400).json({ error: 'No valid order updates provided.' });
  }

  try {
    const { data: existingRows } = await axios.get(
      `${SUPABASE_URL}/rest/v1/orders?id=eq.${encodeURIComponent(id)}&select=id,ticket_code,unit_booked,status,is_redeemed,total_amount,claimed_by&limit=1`,
      { headers: sbHeaders(), timeout: 8000 }
    );
    const existing = Array.isArray(existingRows) ? existingRows[0] : null;
    if (!existing) {
      return res.status(404).json({ error: 'Order not found.' });
    }

    const prevStatusUpper = String(existing.status || '').toUpperCase();
    const nextStatusUpper = String(allowed.status || '').toUpperCase();
    const wasDelivered = prevStatusUpper.includes('DELIVERED') || prevStatusUpper.includes('COMPLETED');
    const wasUnverified =
      prevStatusUpper.includes('VERIFY SMS') ||
      prevStatusUpper.includes('PENDING') ||
      prevStatusUpper.includes('AWAITING') ||
      prevStatusUpper.includes('UNVERIFIED');
    const wasClosedOrVoid =
      prevStatusUpper.includes('NO-SHOW') ||
      prevStatusUpper.includes('CANCELLED') ||
      prevStatusUpper.includes('VOIDED');
    const triesToConfirmPayment =
      Boolean(allowed.status) &&
      (nextStatusUpper.includes('PAID') ||
        nextStatusUpper.includes('DELIVERED') ||
        nextStatusUpper.includes('COMPLETED'));

    if (!isAdmin) {
      if (existing.is_redeemed && allowed.is_redeemed === false) {
        return res.status(403).json({ error: 'Redeemed tickets cannot be reversed without a Manager.' });
      }
      if (prevStatusUpper.includes('DELIVERED & COMPLETED') && allowed.status && nextStatusUpper !== prevStatusUpper) {
        return res.status(403).json({ error: 'Completed orders are locked and require a Manager to edit.' });
      }
      if (wasClosedOrVoid && allowed.status && nextStatusUpper !== prevStatusUpper) {
        return res.status(403).json({ error: 'Cancelled, voided, or no-show orders require a Manager to reopen.' });
      }
      if (wasUnverified && triesToConfirmPayment && !isCashier) {
        return res.status(403).json({
          error: 'Only a Cashier or Manager can verify payment before marking this order paid or delivered.',
        });
      }
    }

    const { data } = await axios.patch(
      `${SUPABASE_URL}/rest/v1/orders?id=eq.${encodeURIComponent(id)}`,
      allowed,
      { headers: { ...sbHeaders(), Prefer: 'return=representation' }, timeout: 10000 }
    );

    const isNowDelivered = nextStatusUpper.includes('DELIVERED') || nextStatusUpper.includes('COMPLETED');
    const isFlagged =
      nextStatusUpper.includes('NO-SHOW') ||
      nextStatusUpper.includes('CANCELLED') ||
      nextStatusUpper.includes('VOIDED');

    let stockUpdates = [];
    if (!wasDelivered && isNowDelivered) {
      stockUpdates = await decrementStockForOrder(existing, req.staff.name).catch((err) => {
        console.error('Auto Stock Decrement Error:', err.response?.data || err.message);
        return [];
      });
    }

    pushAuditLog({
      event: isFlagged ? 'ORDER_FLAGGED_ALERT' : isNowDelivered && !wasDelivered ? 'ORDER_DELIVERED' : 'STAFF_UPDATE_ORDER',
      name: req.staff.name,
      role: req.staff.role,
      orderId: id,
      ticketCode: existing.ticket_code,
      previousStatus: existing.status,
      updates: allowed,
      stockUpdatesCount: stockUpdates.length,
      timestamp: new Date().toISOString(),
    });

    if (isFlagged) {
      sendPushNotifications({
        targetRole: 'admin',
        title: `🚨 Order Flagged — ${existing.ticket_code}`,
        body: `${req.staff.name} set KES ${Number(existing.total_amount || 0).toLocaleString()} order to: ${allowed.status}`,
        url: '/#rl-portal-v829',
        tag: `flag-${existing.ticket_code}`,
        requireInteraction: true,
      }).catch(() => {});
    } else if (!wasDelivered && isNowDelivered) {
      sendPushNotifications({
        targetRole: 'customer',
        title: `🎉 Order Delivered — ${existing.ticket_code}`,
        body: `${req.staff.name} completed your order. Enjoy at Rapid Lounge Voi!`,
        url: '/',
        tag: `delivered-${existing.ticket_code}`,
      }).catch(() => {});
    }

    res.json({ data, stockUpdates });
  } catch (error) {
    res.status(500).json({ error: error.response?.data?.message || 'Failed to update order.' });
  }
});

router.post('/api/staff/heartbeat', requireStaffAuth, async (req, res) => {
  if (!req.staff?.id) return res.status(400).json({ error: 'Invalid staff session.' });
  try {
    const { data: rows } = await axios.get(
      `${SUPABASE_URL}/rest/v1/waiters?id=eq.${encodeURIComponent(req.staff.id)}&select=id,is_blocked&limit=1`,
      { headers: sbHeaders(), timeout: 8000 }
    );
    const staff = Array.isArray(rows) ? rows[0] : null;
    if (!staff || staff.is_blocked) {
      if (staff?.is_blocked) {
        await axios
          .patch(
            `${SUPABASE_URL}/rest/v1/waiters?id=eq.${encodeURIComponent(req.staff.id)}`,
            { is_online: false },
            { headers: sbHeaders(), timeout: 8000 }
          )
          .catch(() => {});
      }
      return res.status(401).json({
        error: 'This staff account is BLOCKED. Contact the Manager.',
        blocked: true,
      });
    }

    await axios.patch(
      `${SUPABASE_URL}/rest/v1/waiters?id=eq.${encodeURIComponent(req.staff.id)}`,
      { is_online: true, last_seen: new Date().toISOString() },
      { headers: sbHeaders(), timeout: 8000 }
    );
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Heartbeat failed.' });
  }
});

router.post('/api/staff/logout', requireStaffAuth, async (req, res) => {
  if (req.staff?.id) {
    await axios
      .patch(
        `${SUPABASE_URL}/rest/v1/waiters?id=eq.${encodeURIComponent(req.staff.id)}`,
        { is_online: false, last_seen: new Date().toISOString() },
        { headers: sbHeaders(), timeout: 8000 }
      )
      .catch(() => {});
  }
  res.json({ ok: true });
});

router.post('/api/staff/login', loginLimiter, smallJson, async (req, res) => {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    return res.status(503).json({ error: 'Server-side auth is not configured yet.' });
  }
  const cleanName = String(req.body?.username || '').trim().slice(0, 60);
  const cleanPin = String(req.body?.pin || '').trim().slice(0, 60);
  if (!cleanName || !cleanPin) {
    return res.status(400).json({ error: 'Please enter both staff name and Login PIN.' });
  }

  const lockKey = `staff:${cleanName.toLowerCase()}`;
  const state = checkLockout(lockKey);
  if (state.locked) return res.status(429).json({ error: state.message });

  try {
    const { data: rows } = await axios.get(
      `${SUPABASE_URL}/rest/v1/waiters?name=ilike.${encodeURIComponent(cleanName)}&select=id,name,badge,role,pin,is_blocked,is_online,last_seen,token_version&limit=1`,
      { headers: sbHeaders(), timeout: 10000 }
    );
    const staff = Array.isArray(rows) ? rows[0] : null;
    if (!staff) return res.status(401).json({ error: recordFail(lockKey, state.lock) });
    if (staff.is_blocked) return res.status(403).json({ error: 'This staff account is BLOCKED. Contact the Manager.' });
    if (!verifySecret(cleanPin, staff.pin)) {
      pushAuditLog({ event: 'STAFF_LOGIN_FAIL', name: cleanName, ip: req.ip, timestamp: new Date().toISOString() });
      return res.status(401).json({ error: recordFail(lockKey, state.lock) });
    }
    if (staff.is_online && staff.last_seen) {
      const age = Date.now() - new Date(staff.last_seen).getTime();
      if (Number.isFinite(age) && age < ACTIVE_SESSION_WINDOW_MS) {
        return res.status(409).json({ error: 'This account is already active on another device. Log out there first.' });
      }
    }
    clearLockout(lockKey);
    const role = String(staff.role || 'waiter').toLowerCase();
    const tv = Number(staff.token_version || 1);
    await axios.patch(
      `${SUPABASE_URL}/rest/v1/waiters?id=eq.${encodeURIComponent(staff.id)}`,
      { is_online: true, last_seen: new Date().toISOString() },
      { headers: sbHeaders(), timeout: 10000 }
    );
    const sessionToken = signSessionToken({ id: staff.id, name: staff.name, role, tv });
    pushAuditLog({ event: 'STAFF_LOGIN_OK', name: staff.name, role, timestamp: new Date().toISOString() });
    res.json({ id: staff.id, name: staff.name, badge: staff.badge || 'Staff Badge', role, sessionToken });
  } catch (error) {
    console.error('Staff Login Error:', error.response?.data || error.message);
    res.status(500).json({ error: 'Connection error verifying credentials.' });
  }
});

export default router;