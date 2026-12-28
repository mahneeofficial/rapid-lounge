import express from 'express';
import axios from 'axios';
import { verifySecret, signSessionToken } from '../../security.js';
import { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ACTIVE_SESSION_WINDOW_MS, sbHeaders } from '../config.js';
import { pushAuditLog, loginLimiter, checkLockout, recordFail, clearLockout } from '../store.js';
import { requireStaffAuth } from '../middleware.js';
import { sendPushNotifications } from './pushRoutes.js';

const router = express.Router();
const smallJson = express.json({ limit: '100kb' });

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
    const isAdmin = String(req.staff.role || '').toLowerCase() === 'admin';
    const { data: existingRows } = await axios.get(
      `${SUPABASE_URL}/rest/v1/orders?id=eq.${encodeURIComponent(id)}&select=id,ticket_code,status,is_redeemed,total_amount,claimed_by&limit=1`,
      { headers: sbHeaders(), timeout: 8000 }
    );
    const existing = Array.isArray(existingRows) ? existingRows[0] : null;
    if (!existing) {
      return res.status(404).json({ error: 'Order not found.' });
    }

    // Prevent non-admin staff from un-redeeming tickets or reopening completed orders
    if (!isAdmin) {
      if (existing.is_redeemed && allowed.is_redeemed === false) {
        return res.status(403).json({ error: 'Redeemed tickets cannot be reversed without a Manager.' });
      }
      const prevStatus = String(existing.status || '').toUpperCase();
      if (prevStatus.includes('DELIVERED & COMPLETED') && allowed.status && allowed.status.toUpperCase() !== prevStatus) {
        return res.status(403).json({ error: 'Completed orders are locked and require a Manager to edit.' });
      }
    }

    const { data } = await axios.patch(
      `${SUPABASE_URL}/rest/v1/orders?id=eq.${encodeURIComponent(id)}`,
      allowed,
      { headers: { ...sbHeaders(), Prefer: 'return=representation' }, timeout: 10000 }
    );

    const nextStatusUpper = String(allowed.status || '').toUpperCase();
    const isFlagged =
      nextStatusUpper.includes('NO-SHOW') ||
      nextStatusUpper.includes('CANCELLED') ||
      nextStatusUpper.includes('VOIDED');

    pushAuditLog({
      event: isFlagged ? 'ORDER_FLAGGED_ALERT' : 'STAFF_UPDATE_ORDER',
      name: req.staff.name,
      role: req.staff.role,
      orderId: id,
      ticketCode: existing.ticket_code,
      previousStatus: existing.status,
      updates: allowed,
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
    }

    res.json({ data });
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