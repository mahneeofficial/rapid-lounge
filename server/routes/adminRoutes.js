import express from 'express';
import axios from 'axios';
import { hashSecret, verifySecret, signSessionToken } from '../../security.js';
import { verifyTotp } from '../totp.js';
import { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ADMIN_WRITABLE_TABLES, sbHeaders } from '../config.js';
import { auditLogs, pushAuditLog, loginLimiter, checkLockout, recordFail, clearLockout } from '../store.js';
import { requireAdminKey, requireAdminSession } from '../middleware.js';

const router = express.Router();
const smallJson = express.json({ limit: '100kb' });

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
  const identifier = String(req.body?.identifier || '').trim().slice(0, 120);
  const password = String(req.body?.password || '').trim().slice(0, 120);
  const totpCode = String(req.body?.totpCode || '').trim().slice(0, 10);
  if (!identifier || !password) {
    return res.status(400).json({ error: 'Please enter both username/email and password.' });
  }

  const lockKey = `admin:${identifier.toLowerCase()}`;
  const state = checkLockout(lockKey);
  if (state.locked) return res.status(429).json({ error: state.message });

  try {
    const filter = `or=(username.eq.${encodeURIComponent(identifier)},email.eq.${encodeURIComponent(identifier)})`;
    const { data: rows } = await axios.get(
      `${SUPABASE_URL}/rest/v1/admin_users?${filter}&select=id,username,email,password_hash,totp_enabled,totp_secret&limit=1`,
      { headers: sbHeaders(), timeout: 10000 }
    );
    const admin = Array.isArray(rows) ? rows[0] : null;
    if (!admin || !verifySecret(password, admin.password_hash)) {
      pushAuditLog({ event: 'ADMIN_LOGIN_FAIL', name: identifier, role: 'admin', ip: req.ip, timestamp: new Date().toISOString() });
      return res.status(401).json({ error: recordFail(lockKey, state.lock) });
    }

    // Server-side 2FA (TOTP) enforcement — secret never leaves the server
    if (admin.totp_enabled && admin.totp_secret) {
      if (!totpCode) {
        return res.status(401).json({
          requireTotp: true,
          error: 'Enter the 6-digit code from your authenticator app.',
        });
      }
      if (!verifyTotp(totpCode, admin.totp_secret)) {
        pushAuditLog({ event: 'ADMIN_2FA_FAIL', name: admin.username, role: 'admin', ip: req.ip, timestamp: new Date().toISOString() });
        return res.status(401).json({
          requireTotp: true,
          error: recordFail(lockKey, state.lock),
        });
      }
    }

    clearLockout(lockKey);
    const sessionToken = signSessionToken({ id: admin.id, username: admin.username, role: 'admin' });
    res.setHeader(
      'Set-Cookie',
      `rl_admin_session=${encodeURIComponent(sessionToken)}; HttpOnly; Secure; SameSite=None; Path=/; Max-Age=7200`
    );
    pushAuditLog({ event: 'ADMIN_LOGIN_OK', name: admin.username, role: 'admin', twoFactor: Boolean(admin.totp_enabled), timestamp: new Date().toISOString() });
    res.json({
      id: admin.id,
      username: admin.username,
      email: admin.email,
      totp_enabled: Boolean(admin.totp_enabled),
      sessionToken,
    });
  } catch (error) {
    console.error('Admin Login Error:', error.response?.data || error.message);
    res.status(500).json({ error: 'Connection error verifying admin credentials.' });
  }
});

router.post('/api/admin/logout', (req, res) => {
  res.setHeader(
    'Set-Cookie',
    'rl_admin_session=; HttpOnly; Secure; SameSite=None; Path=/; Max-Age=0'
  );
  res.json({ ok: true });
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
    const updates = { ...(req.body?.updates || {}) };
    if (table === 'waiters' && updates.pin && !String(updates.pin).startsWith('scrypt:')) {
      updates.pin = hashSecret(updates.pin);
    }
    const { data } = await axios.patch(
      `${SUPABASE_URL}/rest/v1/${table}?id=eq.${encodeURIComponent(String(id))}`,
      updates,
      { headers: { ...sbHeaders(), Prefer: 'return=representation' }, timeout: 10000 }
    );
    pushAuditLog({ event: `ADMIN_UPDATE_${table.toUpperCase()}`, name: req.admin.username, role: 'admin', id, timestamp: new Date().toISOString() });
    res.json({ data });
  } catch (error) {
    res.status(500).json({ error: error.response?.data?.message || 'Update failed.' });
  }
});

router.delete('/api/admin/table/:table', requireAdminSession, smallJson, async (req, res) => {
  const table = String(req.params.table);
  const id = req.body?.id;
  if (!ADMIN_WRITABLE_TABLES.has(table)) return res.status(403).json({ error: 'Table not allowed.' });
  if (id === undefined || id === null) return res.status(400).json({ error: 'Record id is required.' });
  try {
    await axios.delete(`${SUPABASE_URL}/rest/v1/${table}?id=eq.${encodeURIComponent(String(id))}`, {
      headers: sbHeaders(),
      timeout: 10000,
    });
    pushAuditLog({ event: `ADMIN_DELETE_${table.toUpperCase()}`, name: req.admin.username, role: 'admin', id, timestamp: new Date().toISOString() });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.response?.data?.message || 'Delete failed.' });
  }
});

router.get('/api/audit-logs', requireAdminSession, (req, res) => {
  res.json({ success: true, logs: auditLogs });
});

export default router;