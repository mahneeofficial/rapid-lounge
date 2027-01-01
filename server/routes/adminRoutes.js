import express from 'express';
import crypto from 'crypto';
import axios from 'axios';
import { hashSecret, verifySecret, signSessionToken } from '../../security.js';
import { verifyTotp } from '../totp.js';
import { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ADMIN_WRITABLE_TABLES, sbHeaders } from '../config.js';
import { auditLogs, pushAuditLog, loginLimiter, checkLockout, recordFail, clearLockout } from '../store.js';
import { requireAdminKey, requireAdminSession } from '../middleware.js';
import { cleanStr, cleanEmail, cleanPhone, isSafeUrlOrDataImage } from '../validate.js';
import { buildLockoutAlertEmailHtml, parseDeviceLabel } from '../utils/resetEmailTemplates.js';

const router = express.Router();
const smallJson = express.json({ limit: '100kb' });
const profileJson = express.json({ limit: '3mb' });

const SENSITIVE_AUDIT_TABLES = new Set(['waiters', 'menu_items', 'orders', 'reservations']);
const COOKIE_OPTS = 'HttpOnly; Secure; SameSite=None; Path=/';

const RESEND_API_KEY = process.env.RESEND_API_KEY || '';
const RESET_FROM_EMAIL = process.env.RESET_FROM_EMAIL || 'Rapid Lounge <onboarding@resend.dev>';
const BRAND_NAME = process.env.BRAND_NAME || 'Rapid Lounge Voi';
const RESET_LOGO_URL = process.env.RESET_LOGO_URL || 'https://rapid-lounge.vercel.app/logo.png';
const FRONTEND_URL = (process.env.FRONTEND_URL || 'https://rapid-lounge.vercel.app').replace(/\/+$/, '');

const sendLockoutAlertIfLocked = (lockKey, admin, reason, req) => {
  if (!admin?.email || !RESEND_API_KEY || !checkLockout(lockKey).locked) return;
  const refId = `RL-SEC-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const device = parseDeviceLabel(req.headers['user-agent']);
  const timestamp = new Date().toISOString();
  const portalUrl = `${FRONTEND_URL}/#rl-portal-v829`;

  pushAuditLog({
    event: 'ADMIN_LOCKOUT_ALERT_SENT',
    name: admin.username,
    role: 'admin',
    reason,
    refId,
    device,
    ip: req.ip,
    timestamp,
  });

  axios
    .post(
      'https://api.resend.com/emails',
      {
        from: RESET_FROM_EMAIL,
        to: [admin.email],
        subject: `${BRAND_NAME} — Admin Account Locked (${refId})`,
        text: `Too many failed ${reason} attempts locked your ${BRAND_NAME} admin account for 5 minutes. Device: ${device}, IP: ${req.ip || 'Unknown'}, Ref: ${refId}.`,
        html: buildLockoutAlertEmailHtml({
          brandName: BRAND_NAME,
          logoUrl: RESET_LOGO_URL,
          reason,
          ip: req.ip,
          device,
          refId,
          portalUrl,
          timestamp,
        }),
      },
      {
        headers: {
          Authorization: `Bearer ${RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        timeout: 8000,
      }
    )
    .catch((err) => console.error('Lockout Alert Email Error:', err.response?.data || err.message));
};

router.get('/api/admin/me', requireAdminSession, async (req, res) => {
  const baseAdmin = {
    id: req.admin.id,
    username: req.admin.username,
    role: 'admin',
  };

  if (!req.admin?.id || !SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    return res.json({ authenticated: true, admin: baseAdmin });
  }

  try {
    const { data: rows } = await axios.get(
      `${SUPABASE_URL}/rest/v1/admin_users?id=eq.${encodeURIComponent(String(req.admin.id))}&select=id,username,email,phone,avatar_url,totp_enabled&limit=1`,
      { headers: sbHeaders(), timeout: 6000 }
    );
    const row = Array.isArray(rows) ? rows[0] : null;
    if (!row) {
      return res.json({ authenticated: true, admin: baseAdmin });
    }
    return res.json({
      authenticated: true,
      admin: {
        id: row.id,
        username: row.username,
        email: row.email || '',
        phone: row.phone || '',
        avatar_url: row.avatar_url || '',
        totp_enabled: Boolean(row.totp_enabled),
        role: 'admin',
      },
    });
  } catch {
    return res.json({ authenticated: true, admin: baseAdmin });
  }
});

router.post('/api/admin/hash-pin', requireAdminKey, smallJson, (req, res) => {
  const value = String(req.body?.value || '').trim();
  if (value.length < 4 || value.length > 100) {
    return res.status(400).json({ error: 'Value must be 4–100 characters.' });
  }
  res.json({ hash: hashSecret(value) });
});

router.post('/api/admin/login', loginLimiter, smallJson, async (req, res) => {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    return res.status(503).json({ error: 'Server-side auth is not configured yet.' });
  }
  const identifier = cleanStr(req.body?.identifier, 120);
  const password = cleanStr(req.body?.password, 120);
  const totpCode = cleanStr(req.body?.totpCode, 10);
  if (!identifier || !password) {
    return res.status(400).json({ error: 'Please enter both username/email and password.' });
  }

  const lockKey = `admin:${identifier.toLowerCase()}`;
  const state = checkLockout(lockKey);
  if (state.locked) return res.status(429).json({ error: state.message });

  try {
    const filter = `or=(username.eq.${encodeURIComponent(identifier)},email.eq.${encodeURIComponent(identifier)})`;
    const { data: rows } = await axios.get(
      `${SUPABASE_URL}/rest/v1/admin_users?${filter}&select=id,username,email,password_hash,totp_enabled,totp_secret,token_version&limit=1`,
      { headers: sbHeaders(), timeout: 10000 }
    );
    const admin = Array.isArray(rows) ? rows[0] : null;
    if (!admin || !verifySecret(password, admin.password_hash)) {
      pushAuditLog({ event: 'ADMIN_LOGIN_FAIL', name: identifier, role: 'admin', ip: req.ip, timestamp: new Date().toISOString() });
      const failMsg = recordFail(lockKey, state.lock);
      sendLockoutAlertIfLocked(lockKey, admin, 'password', req);
      return res.status(401).json({ error: failMsg });
    }

    if (admin.totp_enabled && admin.totp_secret) {
      if (!totpCode) {
        return res.status(401).json({ requireTotp: true, error: 'Enter the 6-digit code from your authenticator app.' });
      }
      if (!verifyTotp(totpCode, admin.totp_secret)) {
        pushAuditLog({ event: 'ADMIN_2FA_FAIL', name: admin.username, role: 'admin', ip: req.ip, timestamp: new Date().toISOString() });
        const failMsg = recordFail(lockKey, state.lock);
        sendLockoutAlertIfLocked(lockKey, admin, '2FA code', req);
        return res.status(401).json({ requireTotp: true, error: failMsg });
      }
    }

    clearLockout(lockKey);
    const tv = Number(admin.token_version || 1);
    const sessionToken = signSessionToken({ id: admin.id, username: admin.username, role: 'admin', tv });
    res.setHeader('Set-Cookie', `rl_admin_session=${encodeURIComponent(sessionToken)}; ${COOKIE_OPTS}; Max-Age=7200`);
    pushAuditLog({ event: 'ADMIN_LOGIN_OK', name: admin.username, role: 'admin', twoFactor: Boolean(admin.totp_enabled), timestamp: new Date().toISOString() });
    res.json({ id: admin.id, username: admin.username, email: admin.email, totp_enabled: Boolean(admin.totp_enabled) });
  } catch (error) {
    console.error('Admin Login Error:', error.response?.data || error.message);
    res.status(500).json({ error: 'Connection error verifying admin credentials.' });
  }
});

router.post('/api/admin/logout', (req, res) => {
  res.setHeader('Set-Cookie', `rl_admin_session=; ${COOKIE_OPTS}; Max-Age=0`);
  res.json({ ok: true });
});

router.patch('/api/admin/profile', requireAdminSession, profileJson, async (req, res) => {
  if (!req.admin?.id) return res.status(400).json({ error: 'API key sessions cannot edit profile.' });
  const body = req.body || {};
  const updates = {};

  if (body.email !== undefined) {
    const email = cleanEmail(body.email);
    if (!email) return res.status(400).json({ error: 'Invalid email address.' });
    updates.email = email;
  }
  if (body.phone !== undefined) {
    const phone = cleanPhone(body.phone);
    if (!phone) return res.status(400).json({ error: 'Invalid phone number.' });
    updates.phone = phone;
  }
  if (body.avatar_url !== undefined) {
    if (!isSafeUrlOrDataImage(body.avatar_url)) return res.status(400).json({ error: 'Avatar must be HTTPS or an image under 2MB.' });
    updates.avatar_url = body.avatar_url;
  }
  if (typeof body.totp_enabled === 'boolean') {
    updates.totp_enabled = body.totp_enabled;
    if (!body.totp_enabled) {
      updates.totp_secret = '';
    }
  }
  if (typeof body.totp_secret === 'string' && updates.totp_enabled !== false) {
    updates.totp_secret = body.totp_secret.replace(/[^A-Z2-7]/gi, '').toUpperCase().slice(0, 64);
  }

  let rotatedPassword = false;
  if (typeof body.newPassword === 'string' && body.newPassword.trim()) {
    const pw = body.newPassword.trim();
    if (pw.length < 8 || pw.length > 100) {
      return res.status(400).json({ error: 'New password must be 8–100 characters.' });
    }
    updates.password_hash = hashSecret(pw);
    rotatedPassword = true;
  }

  if (Object.keys(updates).length === 0) return res.status(400).json({ error: 'No valid profile updates provided.' });

  try {
    let nextTv = null;
    if (rotatedPassword) {
      const { data: currRows } = await axios.get(
        `${SUPABASE_URL}/rest/v1/admin_users?id=eq.${encodeURIComponent(String(req.admin.id))}&select=token_version&limit=1`,
        { headers: sbHeaders(), timeout: 8000 }
      );
      nextTv = Number(currRows?.[0]?.token_version || 1) + 1;
      updates.token_version = nextTv;
    }

    await axios.patch(`${SUPABASE_URL}/rest/v1/admin_users?id=eq.${encodeURIComponent(String(req.admin.id))}`, updates, {
      headers: sbHeaders(),
      timeout: 10000,
    });

    if (rotatedPassword && nextTv !== null) {
      const freshToken = signSessionToken({ id: req.admin.id, username: req.admin.username, role: 'admin', tv: nextTv });
      res.setHeader('Set-Cookie', `rl_admin_session=${encodeURIComponent(freshToken)}; ${COOKIE_OPTS}; Max-Age=7200`);
    }

    pushAuditLog({
      event: rotatedPassword ? 'ADMIN_PASSWORD_ROTATED' : 'ADMIN_PROFILE_UPDATED',
      name: req.admin.username,
      role: 'admin',
      fields: Object.keys(updates).filter((k) => k !== 'password_hash' && k !== 'totp_secret'),
      timestamp: new Date().toISOString(),
    });
    res.json({ ok: true, rotatedPassword });
  } catch (error) {
    res.status(500).json({ error: error.response?.data?.message || 'Failed to update admin profile.' });
  }
});

router.post('/api/admin/table/:table', requireAdminSession, smallJson, async (req, res) => {
  const table = String(req.params.table);
  if (!ADMIN_WRITABLE_TABLES.has(table)) return res.status(403).json({ error: 'Table not allowed.' });
  try {
    const payload = { ...(req.body || {}) };
    if (table === 'waiters' && payload.pin && !String(payload.pin).startsWith('scrypt:')) {
      payload.pin = hashSecret(payload.pin);
    }
    const { data } = await axios.post(`${SUPABASE_URL}/rest/v1/${table}`, payload, {
      headers: { ...sbHeaders(), Prefer: 'return=representation' },
      timeout: 10000,
    });
    pushAuditLog({ event: `ADMIN_INSERT_${table.toUpperCase()}`, name: req.admin.username, role: 'admin', timestamp: new Date().toISOString() });
    res.json({ data });
  } catch (error) {
    res.status(500).json({ error: error.response?.data?.message || 'Insert failed.' });
  }
});

router.patch('/api/admin/table/:table', requireAdminSession, smallJson, async (req, res) => {
  const table = String(req.params.table);
  const id = req.body?.id;
  if (!ADMIN_WRITABLE_TABLES.has(table)) return res.status(403).json({ error: 'Table not allowed.' });
  if (id === undefined || id === null) return res.status(400).json({ error: 'Record id is required.' });
  try {
    let before = null;
    if (SENSITIVE_AUDIT_TABLES.has(table)) {
      const { data: beforeRows } = await axios.get(
        `${SUPABASE_URL}/rest/v1/${table}?id=eq.${encodeURIComponent(String(id))}&limit=1`,
        { headers: sbHeaders(), timeout: 6000 }
      ).catch(() => ({ data: [] }));
      if (Array.isArray(beforeRows) && beforeRows[0]) {
        const { pin: _p, ...safeBefore } = beforeRows[0];
        before = safeBefore;
      }
    }

    const updates = { ...(req.body?.updates || {}) };
    if (table === 'waiters' && updates.pin && !String(updates.pin).startsWith('scrypt:')) {
      updates.pin = hashSecret(updates.pin);
      updates.token_version = Number(before?.token_version || 1) + 1;
    }
    if (table === 'waiters' && updates.is_blocked === true) {
      updates.token_version = Number(before?.token_version || 1) + 1;
    }

    const { data } = await axios.patch(
      `${SUPABASE_URL}/rest/v1/${table}?id=eq.${encodeURIComponent(String(id))}`,
      updates,
      { headers: { ...sbHeaders(), Prefer: 'return=representation' }, timeout: 10000 }
    );
    const { pin: _newPin, ...safeUpdates } = updates;
    pushAuditLog({
      event: `ADMIN_UPDATE_${table.toUpperCase()}`,
      name: req.admin.username,
      role: 'admin',
      id,
      before,
      after: safeUpdates,
      timestamp: new Date().toISOString(),
    });
    res.json({ data });
  } catch (error) {
    res.status(500).json({ error: error.response?.data?.message || 'Update failed.' });
  }
});

router.delete('/api/admin/table/:table', requireAdminSession, smallJson, async (req, res) => {
  const table = String(req.params.table);
  const id = req.body?.id;
  const reason = cleanStr(req.body?.reason, 200);
  if (!ADMIN_WRITABLE_TABLES.has(table)) return res.status(403).json({ error: 'Table not allowed.' });
  if (id === undefined || id === null) return res.status(400).json({ error: 'Record id is required.' });
  try {
    await axios.delete(`${SUPABASE_URL}/rest/v1/${table}?id=eq.${encodeURIComponent(String(id))}`, {
      headers: sbHeaders(),
      timeout: 10000,
    });
    pushAuditLog({
      event: `ADMIN_DELETE_${table.toUpperCase()}`,
      name: req.admin.username,
      role: 'admin',
      id,
      ...(reason ? { reason } : {}),
      timestamp: new Date().toISOString(),
    });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.response?.data?.message || 'Delete failed.' });
  }
});

router.get('/api/audit-logs', requireAdminSession, async (req, res) => {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    return res.json({ success: true, logs: [...auditLogs].reverse() });
  }
  try {
    const { data } = await axios.get(
      `${SUPABASE_URL}/rest/v1/audit_logs?select=id,event,actor,role,details,created_at&order=created_at.desc&limit=200`,
      { headers: sbHeaders(), timeout: 8000 }
    );
    const rows = Array.isArray(data) ? data : [];
    const logs = rows.map((row) => {
      const details = row?.details && typeof row.details === 'object' ? row.details : {};
      return {
        ...details,
        event: details.event || row.event,
        name: details.name || row.actor,
        role: details.role || row.role || undefined,
        timestamp: details.timestamp || row.created_at,
      };
    });
    return res.json({ success: true, logs });
  } catch (error) {
    console.error('Audit Logs Fetch Error:', error.response?.data || error.message);
    return res.json({ success: true, logs: [...auditLogs].reverse() });
  }
});

export default router;