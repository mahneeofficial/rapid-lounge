import express from 'express';
import axios from 'axios';
import { verifySecret, signSessionToken } from '../../security.js';
import { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ACTIVE_SESSION_WINDOW_MS, sbHeaders } from '../config.js';
import { pushAuditLog, loginLimiter, checkLockout, recordFail, clearLockout } from '../store.js';
import { requireStaffAuth } from '../middleware.js';
import { sendPushNotifications } from './pushRoutes.js';

const router = express.Router();
const smallJson = express.json({ limit: '100kb' });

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

router.patch('/api/staff/orders/:id', requireStaffAuth, smallJson, async (req, res) => {
  const id = String(req.params.id || '').trim();
  if (!id) return res.status(400).json({ error: 'Order id is required.' });
  const allowed = {};
  if (typeof req.body?.claimed_by === 'string') allowed.claimed_by = req.staff.name;
  if (typeof req.body?.status === 'string') allowed.status = req.body.status.slice(0, 120);
  if (typeof req.body?.is_redeemed === 'boolean') allowed.is_redeemed = req.body.is_redeemed;
  if (typeof req.body?.delivered_at === 'string') allowed.delivered_at = req.body.delivered_at.slice(0, 30);

  if (Object.keys(allowed).length === 0) {
    return res.status(400).json({ error: 'No valid order updates provided.' });
  }

  try {
    const staffRole = String(req.staff.role || '').toLowerCase();
    const isAdmin = staffRole === 'admin';
    const isCashier = staffRole === 'cashier';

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