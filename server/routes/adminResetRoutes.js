import express from 'express';
import crypto from 'crypto';
import axios from 'axios';
import { hashSecret, verifySecret, signSessionToken, verifySessionToken } from '../../security.js';
import { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, sbHeaders } from '../config.js';
import { pushAuditLog, loginLimiter, checkLockout, recordFail, clearLockout } from '../store.js';
import { cleanStr, cleanEmail } from '../validate.js';
import {
  buildResetEmailHtml,
  buildPasswordChangedEmailHtml,
  buildCancelResetPageHtml,
  formatEatClockOnly,
  parseDeviceLabel,
} from '../utils/resetEmailTemplates.js';

const router = express.Router();
router.use(express.json({ limit: '32kb' }));

const RESEND_API_KEY = process.env.RESEND_API_KEY || '';
const RESET_FROM_EMAIL = process.env.RESET_FROM_EMAIL || 'Rapid Lounge <onboarding@resend.dev>';
const BRAND_NAME = process.env.BRAND_NAME || 'Rapid Lounge Voi';
const RESET_LOGO_URL = process.env.RESET_LOGO_URL || 'https://rapid-lounge.vercel.app/logo.png';
const FRONTEND_URL = (process.env.FRONTEND_URL || 'https://rapid-lounge.vercel.app').replace(/\/+$/, '');
const CODE_TTL_MS = 10 * 60 * 1000;

const makeRefId = () => `RL-SEC-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

const sendResendEmail = async ({ to, subject, text, html }) => {
  if (!RESEND_API_KEY) return;
  await axios.post(
    'https://api.resend.com/emails',
    { from: RESET_FROM_EMAIL, to: [to], subject, text, html },
    {
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      timeout: 8000,
    }
  );
};

router.post('/api/admin/forgot-password', loginLimiter, async (req, res) => {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    return res.status(503).json({ error: 'Server auth storage is not configured.' });
  }
  const email = cleanEmail(req.body?.email);
  const genericMsg = {
    ok: true,
    message: 'If that email is registered, a 6-digit reset code has been sent.',
  };
  if (!email) return res.json(genericMsg);

  try {
    const { data: rows } = await axios.get(
      `${SUPABASE_URL}/rest/v1/admin_users?email=eq.${encodeURIComponent(email)}&select=id,username,email,totp_enabled&limit=1`,
      { headers: sbHeaders(), timeout: 8000 }
    );
    const admin = Array.isArray(rows) ? rows[0] : null;
    if (!admin || !RESEND_API_KEY) return res.json(genericMsg);

    const code = String(crypto.randomInt(100000, 1000000));
    const expiresAt = new Date(Date.now() + CODE_TTL_MS).toISOString();
    const refId = makeRefId();
    const device = parseDeviceLabel(req.headers['user-agent']);

    const { data: createdRows } = await axios.post(
      `${SUPABASE_URL}/rest/v1/admin_password_resets`,
      {
        admin_id: String(admin.id),
        code_hash: hashSecret(code),
        expires_at: expiresAt,
        used: false,
      },
      { headers: { ...sbHeaders(), Prefer: 'return=representation' }, timeout: 8000 }
    );
    const resetRow = Array.isArray(createdRows) ? createdRows[0] : null;

    const cancelToken = signSessionToken(
      { action: 'cancel_reset', resetId: resetRow?.id, adminId: admin.id, username: admin.username, refId },
      CODE_TTL_MS
    );
    const serverBase = `${req.protocol}://${req.get('host')}`;
    const cancelUrl = `${serverBase}/api/admin/cancel-reset?token=${encodeURIComponent(cancelToken)}`;
    const portalUrl = `${FRONTEND_URL}/#rl-portal-v829`;

    await sendResendEmail({
      to: admin.email,
      subject: `${code} is your ${BRAND_NAME} reset code`,
      text: `Your 6-digit password reset code is: ${code}\nValid until: ${formatEatClockOnly(expiresAt)}\nDevice: ${device}\nRef: ${refId}\n\nWasn't you? Cancel this code: ${cancelUrl}`,
      html: buildResetEmailHtml({
        brandName: BRAND_NAME,
        logoUrl: RESET_LOGO_URL,
        code,
        expiresAt,
        ip: req.ip,
        device,
        refId,
        portalUrl,
        cancelUrl,
        totpEnabled: Boolean(admin.totp_enabled),
      }),
    });

    pushAuditLog({
      event: 'ADMIN_RESET_CODE_SENT',
      name: admin.username,
      role: 'admin',
      refId,
      device,
      ip: req.ip,
      timestamp: new Date().toISOString(),
    });
    return res.json(genericMsg);
  } catch (error) {
    console.error('Forgot Password Error:', error.response?.data || error.message);
    return res.json(genericMsg);
  }
});

router.get('/api/admin/cancel-reset', async (req, res) => {
  res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'");
  const portalUrl = `${FRONTEND_URL}/#rl-portal-v829`;
  const payload = verifySessionToken(String(req.query?.token || ''));

  if (!payload || payload.action !== 'cancel_reset' || !payload.resetId) {
    return res.status(400).send(
      buildCancelResetPageHtml({
        ok: false,
        brandName: BRAND_NAME,
        message: 'This cancellation link has expired or was already used. If you are worried about your account, sign in and change your password.',
        portalUrl,
      })
    );
  }

  try {
    await axios.patch(
      `${SUPABASE_URL}/rest/v1/admin_password_resets?id=eq.${encodeURIComponent(String(payload.resetId))}`,
      { used: true },
      { headers: sbHeaders(), timeout: 8000 }
    );
    pushAuditLog({
      event: 'SUSPICIOUS_RESET_CANCELLED',
      name: payload.username || 'admin',
      role: 'admin',
      refId: payload.refId,
      ip: req.ip,
      timestamp: new Date().toISOString(),
    });
    return res.status(200).send(
      buildCancelResetPageHtml({
        ok: true,
        brandName: BRAND_NAME,
        message: `Reset request ${payload.refId || ''} has been permanently invalidated and logged. Your password was NOT changed.`,
        portalUrl,
      })
    );
  } catch (error) {
    console.error('Cancel Reset Error:', error.response?.data || error.message);
    return res.status(500).send(
      buildCancelResetPageHtml({
        ok: false,
        brandName: BRAND_NAME,
        message: 'Could not cancel the reset code right now. Please sign in and rotate your password if needed.',
        portalUrl,
      })
    );
  }
});

router.post('/api/admin/reset-password', loginLimiter, async (req, res) => {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    return res.status(503).json({ error: 'Server auth storage is not configured.' });
  }
  const email = cleanEmail(req.body?.email);
  const code = cleanStr(req.body?.code, 10).replace(/\D/g, '');
  const newPassword = cleanStr(req.body?.newPassword, 120);

  if (!email || code.length !== 6) {
    return res.status(400).json({ error: 'Enter your email and the 6-digit code.' });
  }
  if (newPassword.length < 8 || newPassword.length > 100) {
    return res.status(400).json({ error: 'New password must be 8–100 characters.' });
  }

  const lockKey = `reset:${email.toLowerCase()}`;
  const state = checkLockout(lockKey);
  if (state.locked) return res.status(429).json({ error: state.message });

  try {
    const { data: adminRows } = await axios.get(
      `${SUPABASE_URL}/rest/v1/admin_users?email=eq.${encodeURIComponent(email)}&select=id,username,email,token_version&limit=1`,
      { headers: sbHeaders(), timeout: 8000 }
    );
    const admin = Array.isArray(adminRows) ? adminRows[0] : null;
    if (!admin) return res.status(400).json({ error: recordFail(lockKey, state.lock) });

    const { data: resetRows } = await axios.get(
      `${SUPABASE_URL}/rest/v1/admin_password_resets?admin_id=eq.${encodeURIComponent(String(admin.id))}&used=eq.false&order=id.desc&limit=1`,
      { headers: sbHeaders(), timeout: 8000 }
    );
    const reset = Array.isArray(resetRows) ? resetRows[0] : null;
    const isExpired = !reset || new Date(reset.expires_at).getTime() < Date.now();

    if (isExpired || !verifySecret(code, reset.code_hash)) {
      pushAuditLog({ event: 'ADMIN_RESET_FAIL', name: admin.username, role: 'admin', ip: req.ip, timestamp: new Date().toISOString() });
      return res.status(400).json({ error: recordFail(lockKey, state.lock) });
    }

    await axios.patch(
      `${SUPABASE_URL}/rest/v1/admin_password_resets?id=eq.${encodeURIComponent(String(reset.id))}`,
      { used: true },
      { headers: sbHeaders(), timeout: 8000 }
    );

    const nextTv = Number(admin.token_version || 1) + 1;
    await axios.patch(
      `${SUPABASE_URL}/rest/v1/admin_users?id=eq.${encodeURIComponent(String(admin.id))}`,
      { password_hash: hashSecret(newPassword), token_version: nextTv },
      { headers: sbHeaders(), timeout: 8000 }
    );

    const timestamp = new Date().toISOString();
    const refId = makeRefId();
    const device = parseDeviceLabel(req.headers['user-agent']);
    clearLockout(lockKey);
    pushAuditLog({ event: 'ADMIN_PASSWORD_RESET_OK', name: admin.username, role: 'admin', refId, device, ip: req.ip, timestamp });

    sendResendEmail({
      to: admin.email || email,
      subject: `${BRAND_NAME} — Admin Password Changed (${refId})`,
      text: `Your ${BRAND_NAME} admin password was changed at ${timestamp} (${device}, IP ${req.ip || 'Unknown'}, Ref ${refId}). All previous sessions have been signed out.`,
      html: buildPasswordChangedEmailHtml({
        brandName: BRAND_NAME,
        logoUrl: RESET_LOGO_URL,
        ip: req.ip,
        device,
        refId,
        timestamp,
      }),
    }).catch((err) => console.error('Reset Alert Email Error:', err.response?.data || err.message));

    return res.json({ ok: true, message: 'Password updated. All old sessions have been signed out.' });
  } catch (error) {
    console.error('Reset Password Error:', error.response?.data || error.message);
    return res.status(500).json({ error: 'Could not reset password right now.' });
  }
});

export default router;