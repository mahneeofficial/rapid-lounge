import express from 'express';
import crypto from 'crypto';
import axios from 'axios';
import { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, TILL_NUMBER, sbHeaders } from '../config.js';
import { callbackResults, setCallbackResult, pushAuditLog, orderLimiter } from '../store.js';
import { resolveVerifiedAmount } from '../middleware.js';
import { sendPushNotifications } from './pushRoutes.js';

const router = express.Router();
const smallJson = express.json({ limit: '100kb' });

const CASH_COOLDOWN_MS = 2 * 60 * 1000;
const CALL_WAITER_COOLDOWN_MS = 60 * 1000;
const PUBLIC_ISSUE_COOLDOWN_MS = 30 * 1000;
const MAX_ACTIVE_CASH_ORDERS_PER_PHONE = 2;
const MAX_NOSHOWS_24H = 2;

const cashCooldownByIp = new Map();
const cashCooldownByPhone = new Map();
const publicIssueCooldown = new Map();

function notifyStaffRoles(roles, payload) {
  roles.forEach((targetRole) => {
    sendPushNotifications({ ...payload, targetRole }).catch(() => {});
  });
}

setInterval(() => {
  const now = Date.now();
  for (const [k, exp] of cashCooldownByPhone.entries()) {
    if (now > exp) cashCooldownByPhone.delete(k);
  }
  for (const [k, exp] of cashCooldownByIp.entries()) {
    if (now > exp) cashCooldownByIp.delete(k);
  }
  for (const [k, exp] of publicIssueCooldown.entries()) {
    if (now > exp) publicIssueCooldown.delete(k);
  }
}, 5 * 60 * 1000).unref();

function normalizePhone(raw = '') {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.startsWith('0') && digits.length === 10) return `254${digits.slice(1)}`;
  if (digits.length === 9 && (digits.startsWith('7') || digits.startsWith('1'))) return `254${digits}`;
  return digits;
}

function getClientIp(req) {
  return String(req.ip || req.socket?.remoteAddress || 'unknown').replace(/^::ffff:/i, '').trim();
}

async function buildVerifiedItemsDescription(cartItems, fallbackText = '') {
  if (!Array.isArray(cartItems) || cartItems.length === 0) {
    return String(fallbackText || 'Bar Order').trim().replace(/[[\]]/g, '').slice(0, 400);
  }
  try {
    const { data } = await axios.get(
      `${SUPABASE_URL}/rest/v1/menu_items?select=id,name&limit=500`,
      { headers: sbHeaders(), timeout: 8000 }
    );
    const catalog = Array.isArray(data) ? data : [];
    const byId = new Map(catalog.map((m) => [String(m.id), String(m.name || 'Item').trim()]));
    const parts = [];
    for (const item of cartItems) {
      const qty = Math.max(1, Math.min(100, Math.floor(Number(item?.qty || 1))));
      const realName = byId.get(String(item?.id));
      if (realName) parts.push(`${qty}x ${realName}`);
    }
    if (parts.length > 0) return parts.join(', ').slice(0, 400);
  } catch {
    // Fall back to sanitized text if catalog lookup temporarily fails
  }
  return String(fallbackText || 'Bar Order').trim().replace(/[[\]]/g, '').slice(0, 400);
}

async function checkCashAbuseRules(normalizedPhone, ip) {
  const now = Date.now();
  const phoneWait = (cashCooldownByPhone.get(normalizedPhone) || 0) - now;
  if (phoneWait > 0) {
    return {
      blocked: true,
      status: 429,
      error: `Please wait ${Math.ceil(phoneWait / 1000)}s before placing another cash order.`,
    };
  }
  const ipWait = (cashCooldownByIp.get(ip) || 0) - now;
  if (ipWait > 0) {
    return {
      blocked: true,
      status: 429,
      error: `Too many cash orders from this connection. Try again in ${Math.ceil(ipWait / 1000)}s.`,
    };
  }

  const last9 = normalizedPhone.slice(-9);
  if (last9.length >= 9) {
    // Check manager-maintained blocked_phones blacklist first
    const { data: blockedRows } = await axios.get(
      `${SUPABASE_URL}/rest/v1/blocked_phones?phone=ilike.*${encodeURIComponent(last9)}*&select=id,reason&limit=1`,
      { headers: sbHeaders(), timeout: 6000 }
    ).catch(() => ({ data: [] }));

    if (Array.isArray(blockedRows) && blockedRows.length > 0) {
      return {
        blocked: true,
        status: 403,
        error: 'Cash-on-delivery is disabled for this phone number. Please pay via M-Pesa.',
      };
    }

    const { data: recentOrders } = await axios.get(
      `${SUPABASE_URL}/rest/v1/orders?phone=ilike.*${encodeURIComponent(last9)}*&select=id,status,created_at&order=id.desc&limit=15`,
      { headers: sbHeaders(), timeout: 6000 }
    );
    const rows = Array.isArray(recentOrders) ? recentOrders : [];
    const dayAgo = now - 24 * 60 * 60 * 1000;

    const noShowCount = rows.filter((r) => {
      const isNoShow = String(r.status || '').toUpperCase().includes('NO-SHOW');
      const createdMs = r.created_at ? new Date(r.created_at).getTime() : now;
      return isNoShow && createdMs >= dayAgo;
    }).length;

    if (noShowCount >= MAX_NOSHOWS_24H) {
      return {
        blocked: true,
        status: 403,
        error: 'Cash-on-delivery is temporarily disabled for this phone number due to repeated no-shows. Please pay via M-Pesa.',
      };
    }

    const activeCashCount = rows.filter((r) => {
      const st = String(r.status || '').toUpperCase();
      return (
        st.includes('CASH') &&
        st !== 'DELIVERED & COMPLETED' &&
        !st.includes('NO-SHOW') &&
        !st.includes('CANCELLED') &&
        !st.includes('VOIDED')
      );
    }).length;

    if (activeCashCount >= MAX_ACTIVE_CASH_ORDERS_PER_PHONE) {
      return {
        blocked: true,
        status: 429,
        error: 'You already have pending cash orders. Please settle them with your waiter or pay via M-Pesa.',
      };
    }
  }

  return { blocked: false };
}

async function loadPaymentRecord(cid) {
  if (callbackResults.has(cid)) return callbackResults.get(cid);
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) return null;
  try {
    const { data } = await axios.get(
      `${SUPABASE_URL}/rest/v1/mpesa_transactions?checkout_request_id=eq.${encodeURIComponent(cid)}&limit=1`,
      { headers: sbHeaders(), timeout: 5000 }
    );
    const row = Array.isArray(data) ? data[0] : null;
    if (!row) return null;
    const mapped = {
      status: row.status,
      expectedAmount: Number(row.expected_amount || 0),
      paidAmount: Number(row.paid_amount || 0),
      resultCode: row.result_code,
      resultDesc: row.result_desc,
      receiptNumber: row.receipt_number,
      orderSaved: Boolean(row.order_saved),
      ticketCode: row.ticket_code,
      updatedAt: row.updated_at,
    };
    setCallbackResult(cid, mapped);
    return mapped;
  } catch {
    return null;
  }
}

async function markPaymentSaved(cid, payment, ticketCode) {
  setCallbackResult(cid, { ...payment, orderSaved: true, ticketCode });
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) return;
  await axios
    .patch(
      `${SUPABASE_URL}/rest/v1/mpesa_transactions?checkout_request_id=eq.${encodeURIComponent(cid)}`,
      { order_saved: true, ticket_code: ticketCode, updated_at: new Date().toISOString() },
      { headers: sbHeaders(), timeout: 5000 }
    )
    .catch(() => {});
}

// Public privacy-safe reservation availability check (no PII returned)
router.get('/api/reservations/availability', async (req, res) => {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    return res.status(503).json({ error: 'Database service unavailable.' });
  }
  const rawDate = String(req.query?.date || '').trim();
  const activeDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
    ? rawDate
    : new Date().toISOString().slice(0, 10);

  try {
    const { data } = await axios.get(
      `${SUPABASE_URL}/rest/v1/reservations?date=eq.${encodeURIComponent(activeDate)}&select=unit_booked,guests,status`,
      { headers: sbHeaders(), timeout: 8000 }
    );
    const rows = (Array.isArray(data) ? data : []).map((r) => ({
      unit_booked: r.unit_booked || '',
      guests: r.guests || '',
      status: r.status || '',
    }));
    res.json({ ok: true, data: rows });
  } catch (error) {
    console.error('Reservation Availability Error:', error.response?.data || error.message);
    res.status(500).json({ error: 'Could not load availability.' });
  }
});

// Public privacy-safe order status polling for OrderSuccessCard (no phone/internal IDs)
router.get('/api/orders/status/:ticketCode', async (req, res) => {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    return res.status(503).json({ error: 'Database service unavailable.' });
  }
  const ticketCode = String(req.params.ticketCode || '').trim().toUpperCase().slice(0, 40);
  if (!/^RL-BAR-\d{4,6}$/.test(ticketCode)) {
    return res.status(400).json({ error: 'Invalid ticket code.' });
  }
  try {
    const { data } = await axios.get(
      `${SUPABASE_URL}/rest/v1/orders?ticket_code=eq.${encodeURIComponent(ticketCode)}&select=status,claimed_by,delivered_at,unit_booked,customer_name,created_at&limit=1`,
      { headers: sbHeaders(), timeout: 8000 }
    );
    const row = Array.isArray(data) ? data[0] : null;
    if (!row) return res.status(404).json({ error: 'Order not found.' });
    res.json({ ok: true, data: row });
  } catch {
    res.status(500).json({ error: 'Could not load order status.' });
  }
});

// Rate-limited public guest issue endpoint (Call Waiter, App Feedback, Guest Feedback, No-Show Dispute)
router.post('/api/public/issues', orderLimiter, smallJson, async (req, res) => {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    return res.status(503).json({ error: 'Database service unavailable.' });
  }
  const category = String(req.body?.category || '').trim();
  const table = String(req.body?.table || '').trim().slice(0, 60);
  const ticketCode = String(req.body?.ticketCode || '').trim().toUpperCase().slice(0, 40);
  const comment = String(req.body?.message || '').trim().slice(0, 300);
  const rating = Number(req.body?.rating || 0);
  const ip = getClientIp(req);
  const now = Date.now();

  const allowedCategories = new Set(['Call Waiter', 'App Feedback', 'Guest Feedback', 'No-Show Dispute']);
  if (!allowedCategories.has(category)) {
    return res.status(400).json({ error: 'Invalid request category.' });
  }

  let staffName = table ? `Guest @ ${table}` : 'Website Guest';
  let finalMessage = '';
  let cooldownKey = `${category}:${ip}:${table.toLowerCase()}`;
  let cooldownMs = PUBLIC_ISSUE_COOLDOWN_MS;

  if (category === 'Call Waiter') {
    if (!table) return res.status(400).json({ error: 'Please enter your table or room number first.' });
    cooldownMs = CALL_WAITER_COOLDOWN_MS;
    finalMessage = `Table/Room ${table} requested a waiter on the floor.`;
  } else if (category === 'App Feedback') {
    if (!comment) return res.status(400).json({ error: 'Please enter your feedback.' });
    finalMessage = `[APP FEEDBACK] ${comment}`;
  } else {
    if (!/^RL-BAR-\d{4,6}$/.test(ticketCode)) {
      return res.status(400).json({ error: 'Valid order ticket code is required.' });
    }
    cooldownKey = `${category}:${ticketCode}`;
    const { data: orderRows } = await axios.get(
      `${SUPABASE_URL}/rest/v1/orders?ticket_code=eq.${encodeURIComponent(ticketCode)}&select=ticket_code,status,claimed_by,total_amount&limit=1`,
      { headers: sbHeaders(), timeout: 8000 }
    ).catch(() => ({ data: [] }));
    const order = Array.isArray(orderRows) ? orderRows[0] : null;
    if (!order) return res.status(404).json({ error: 'Order ticket not found.' });

    const waiterNote = order.claimed_by ? ` (Waiter: ${order.claimed_by})` : '';
    if (category === 'No-Show Dispute') {
      cooldownMs = 5 * 60 * 1000;
      finalMessage = `[URGENT DISPUTE] Guest disputes No-Show/Void on ${order.ticket_code}${waiterNote} — KES ${Number(order.total_amount || 0).toLocaleString()}. Status was: ${order.status || 'Unknown'}`;
    } else {
      if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
        return res.status(400).json({ error: 'Please select a star rating between 1 and 5.' });
      }
      cooldownMs = 5 * 60 * 1000;
      finalMessage = `[GUEST RATING ${Math.round(rating)}/5] Order ${order.ticket_code}${waiterNote}: ${comment || 'No extra comment.'}`;
    }
  }

  const waitMs = (publicIssueCooldown.get(cooldownKey) || 0) - now;
  if (waitMs > 0) {
    return res.status(429).json({
      error: `Please wait ${Math.ceil(waitMs / 1000)}s before sending another request.`,
    });
  }

  try {
    await axios.post(
      `${SUPABASE_URL}/rest/v1/staff_issues`,
      [{ staff_name: staffName, category, message: finalMessage, status: 'Open' }],
      { headers: sbHeaders(), timeout: 10000 }
    );
    publicIssueCooldown.set(cooldownKey, now + cooldownMs);

    if (category === 'Call Waiter') {
      notifyStaffRoles(['waiter', 'admin'], {
        title: `🔔 Call Waiter — ${table}`,
        body: `Guest at ${table} requested assistance on the floor.`,
        url: '/#waiter',
        tag: `call-${table}`,
      });
    } else if (category === 'No-Show Dispute') {
      notifyStaffRoles(['admin'], {
        title: `🚨 Urgent Dispute — ${ticketCode}`,
        body: `Guest disputes No-Show/Void on ${ticketCode}.`,
        url: '/#rl-portal-v829',
        tag: `dispute-${ticketCode}`,
      });
    }

    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ error: error.response?.data?.message || 'Could not submit request.' });
  }
});

router.post('/api/orders/cash', orderLimiter, smallJson, async (req, res) => {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    return res.status(503).json({ error: 'Database service unavailable.' });
  }
  const customerName = String(req.body?.customerName || '').trim().slice(0, 80);
  const phone = String(req.body?.phone || '').trim().slice(0, 20);
  const tableNumber = String(req.body?.tableNumber || '').trim().slice(0, 60);
  const ticketCode = `RL-BAR-${crypto.randomInt(10000, 100000)}`;

  if (!customerName || !phone || !tableNumber) {
    return res.status(400).json({ error: 'Customer name, phone, and table are required.' });
  }

  const normalizedPhone = normalizePhone(phone);
  const ip = getClientIp(req);
  if (normalizedPhone.length < 9) {
    return res.status(400).json({ error: 'Please enter a valid phone number.' });
  }

  try {
    const abuseCheck = await checkCashAbuseRules(normalizedPhone, ip);
    if (abuseCheck.blocked) {
      pushAuditLog({
        event: 'ORDER_CASH_BLOCKED',
        phone: normalizedPhone,
        ip,
        reason: abuseCheck.error,
        timestamp: new Date().toISOString(),
      });
      return res.status(abuseCheck.status).json({ error: abuseCheck.error });
    }

    const verifiedTotal = await resolveVerifiedAmount({ cartItems: req.body?.cartItems });
    const verifiedDesc = await buildVerifiedItemsDescription(req.body?.cartItems, req.body?.itemsDescription);

    const { data } = await axios.post(
      `${SUPABASE_URL}/rest/v1/orders`,
      {
        customer_name: customerName,
        phone,
        unit_booked: `${tableNumber} [${verifiedDesc}]`,
        total_amount: verifiedTotal,
        ticket_code: ticketCode,
        status: 'CASH ON DELIVERY - Awaiting Bartender',
        is_redeemed: false,
      },
      { headers: { ...sbHeaders(), Prefer: 'return=representation' }, timeout: 10000 }
    );

    cashCooldownByPhone.set(normalizedPhone, Date.now() + CASH_COOLDOWN_MS);
    cashCooldownByIp.set(ip, Date.now() + CASH_COOLDOWN_MS);
    pushAuditLog({
      event: 'ORDER_CASH_CREATED',
      ticketCode,
      total: verifiedTotal,
      phone: normalizedPhone,
      ip,
      timestamp: new Date().toISOString(),
    });

    notifyStaffRoles(['admin', 'waiter', 'bartender'], {
      title: `New Cash Order - ${tableNumber}`,
      body: `${ticketCode} - KES ${Number(verifiedTotal).toLocaleString()} (${customerName})`,
      url: '/#waiter',
      tag: `order-${ticketCode}`,
    });

    res.json({ ok: true, ticketCode, total: verifiedTotal, data });
  } catch (error) {
    res.status(400).json({ error: error.response?.data?.message || error.message || 'Could not dispatch order.' });
  }
});

router.post('/api/orders/confirm', orderLimiter, smallJson, async (req, res) => {
  const checkoutRequestId = String(req.body?.checkoutRequestId || '').trim();
  const payment = await loadPaymentRecord(checkoutRequestId);
  if (!payment || payment.status !== 'paid') {
    return res.status(402).json({ error: 'Payment has not been verified by M-Pesa.' });
  }
  if (payment.orderSaved) {
    return res.json({ ok: true, ticketCode: payment.ticketCode, duplicate: true });
  }

  const customerName = String(req.body?.customerName || '').trim().slice(0, 80);
  const phone = String(req.body?.phone || '').trim().slice(0, 20);
  const tableNumber = String(req.body?.tableNumber || '').trim().slice(0, 60);
  const ticketCode = `RL-BAR-${crypto.randomInt(10000, 100000)}`;
  const receipt = payment.receiptNumber ? `[${payment.receiptNumber}] ` : '';
  const verifiedDesc = await buildVerifiedItemsDescription(req.body?.cartItems, req.body?.itemsDescription);

  try {
    await axios.post(
      `${SUPABASE_URL}/rest/v1/orders`,
      {
        customer_name: customerName,
        phone,
        unit_booked: `${tableNumber} [${verifiedDesc}]`,
        total_amount: payment.expectedAmount,
        ticket_code: ticketCode,
        status: `PAID (M-Pesa) ${receipt}- Awaiting Bartender`,
        is_redeemed: false,
      },
      { headers: sbHeaders(), timeout: 10000 }
    );
    await markPaymentSaved(checkoutRequestId, payment, ticketCode);
    pushAuditLog({
      event: 'ORDER_MPESA_CONFIRMED',
      ticketCode,
      total: payment.expectedAmount,
      receiptNumber: payment.receiptNumber,
      timestamp: new Date().toISOString(),
    });

    notifyStaffRoles(['admin', 'waiter', 'bartender'], {
      title: `Paid M-Pesa Order - ${tableNumber}`,
      body: `${ticketCode} - KES ${Number(payment.expectedAmount).toLocaleString()} (${customerName})`,
      url: '/#waiter',
      tag: `order-${ticketCode}`,
    });

    res.json({ ok: true, ticketCode, total: payment.expectedAmount });
  } catch (error) {
    res.status(500).json({ error: error.response?.data?.message || 'Could not save verified order.' });
  }
});

router.post('/api/reservations/confirm', orderLimiter, smallJson, async (req, res) => {
  const checkoutRequestId = String(req.body?.checkoutRequestId || '').trim();
  const payment = await loadPaymentRecord(checkoutRequestId);
  if (!payment || payment.status !== 'paid') {
    return res.status(402).json({ error: 'Payment has not been verified by M-Pesa.' });
  }
  if (payment.orderSaved) {
    return res.json({ ok: true, ticketCode: payment.ticketCode, duplicate: true });
  }

  const ticketCode = `RL-VIP-${crypto.randomInt(100000, 1000000)}`;
  const receipt = payment.receiptNumber ? `[${payment.receiptNumber}] ` : '';
  const b = req.body || {};
  const customerName = String(b.customerName || '').trim().slice(0, 80);
  const unitBooked = String(b.unitBooked || '').slice(0, 200);

  try {
    await axios.post(
      `${SUPABASE_URL}/rest/v1/reservations`,
      {
        customer_name: customerName,
        phone: String(b.phone || '').trim().slice(0, 20),
        date: String(b.date || '').slice(0, 20),
        time: String(b.time || '9:00 PM').slice(0, 10),
        guests: String(b.guests || '').slice(0, 60),
        unit_booked: unitBooked,
        total_amount: payment.expectedAmount,
        ticket_code: ticketCode,
        payment_status: `Verified KES ${payment.expectedAmount} ${receipt}via Till ${TILL_NUMBER}`,
        status: 'Confirmed',
        checkout_request_id: checkoutRequestId,
      },
      { headers: sbHeaders(), timeout: 10000 }
    );
    await markPaymentSaved(checkoutRequestId, payment, ticketCode);
    pushAuditLog({
      event: 'RESERVATION_CONFIRMED',
      ticketCode,
      total: payment.expectedAmount,
      receiptNumber: payment.receiptNumber,
      timestamp: new Date().toISOString(),
    });

    notifyStaffRoles(['admin', 'waiter'], {
      title: `New VIP Booking - ${unitBooked || 'Lounge'}`,
      body: `${ticketCode} - KES ${Number(payment.expectedAmount).toLocaleString()} (${customerName})`,
      url: '/#rl-portal-v829',
      tag: `res-${ticketCode}`,
    });

    res.json({ ok: true, ticketCode });
  } catch (error) {
    res.status(500).json({ error: error.response?.data?.message || 'Could not save verified reservation.' });
  }
});

export default router;