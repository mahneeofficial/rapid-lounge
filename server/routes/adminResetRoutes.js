import express from 'express';
import crypto from 'crypto';
import axios from 'axios';
import { hashSecret, verifySecret } from '../../security.js';
import { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, sbHeaders } from '../config.js';
import { pushAuditLog, loginLimiter, checkLockout, recordFail, clearLockout } from '../store.js';
import { cleanStr, cleanEmail } from '../validate.js';

const router = express.Router();
router.use(express.json({ limit: '32kb' }));

const RESEND_API_KEY = process.env.RESEND_API_KEY || '';
const RESET_FROM_EMAIL = process.env.RESET_FROM_EMAIL || 'Rapid Lounge <onboarding@resend.dev>';
const BRAND_NAME = process.env.BRAND_NAME || 'Rapid Lounge Voi';
const RESET_LOGO_URL = process.env.RESET_LOGO_URL || 'https://rapid-lounge.vercel.app/logo.png';
const CODE_TTL_MS = 10 * 60 * 1000;

const buildResetEmailHtml = (code) => `<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#09090b;font-family:Arial,Helvetica,sans-serif;color:#f4f4f5;">
    <div style="max-width:460px;margin:0 auto;background:#18181b;border:1px solid #27272a;border-radius:16px;padding:32px;text-align:center;">
      <img src="${RESET_LOGO_URL}" alt="${BRAND_NAME}" style="width:64px;height:64px;border-radius:12px;object-fit:contain;margin-bottom:12px;" />
      <h2 style="margin:0 0 8px;color:#f59e0b;font-size:20px;">${BRAND_NAME}</h2>
      <p style="margin:0 0 24px;color:#a1a1aa;font-size:13px;">Admin Password Reset Verification</p>
      <div style="background:#09090b;border:1px solid #f59e0b;border-radius:12px;padding:18px;margin:0 auto 20px;display:inline-block;min-width:220px;">
        <span style="font-family:monospace;font-size:32px;font-weight:bold;letter-spacing:8px;color:#ffffff;">${code}</span>
      </div>
      <p style="margin:0 0 12px;color:#d4d4d8;font-size:13px;">Enter this 6-digit code in the Manager Login screen to reset your password.</p>
      <p style="margin:0;color:#71717a;font-size:11px;">This code expires in <strong>10 minutes</strong> and can only be used once. If you did not request this, you can safely ignore this email.</p>
    </div>
  </body>
</html>`;

const buildPasswordChangedEmailHtml = (ip, timestamp) => `<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#09090b;font-family:Arial,Helvetica,sans-serif;color:#f4f4f5;">
    <div style="max-width:460px;margin:0 auto;background:#18181b;border:1px solid #27272a;border-radius:16px;padding:32px;text-align:center;">
      <img src="${RESET_LOGO_URL}" alt="${BRAND_NAME}" style="width:64px;height:64px;border-radius:12px;object-fit:contain;margin-bottom:12px;" />
      <h2 style="margin:0 0 8px;color:#10b981;font-size:20px;">Password Changed</h2>
      <p style="margin:0 0 20px;color:#a1a1aa;font-size:13px;">${BRAND_NAME} Admin Security Alert</p>
      <div style="background:#09090b;border:1px solid #27272a;border-radius:12px;padding:16px;text-align:left;font-size:12px;color:#d4d4d8;margin-bottom:20px;">
        <p style="margin:0 0 6px;"><strong>Time (UTC):</strong> ${timestamp}</p>
        <p style="margin:0;"><strong>IP Address:</strong> ${ip || 'Unknown'}</p>
      </div>
      <p style="margin:0 0 10px;color:#d4d4d8;font-size:12px;">All previous admin sessions have been signed out automatically.</p>
      <p style="margin:0;color:#ef4444;font-size:11px;">If you did not make this change, reset your password immediately and review your audit logs.</p>
    </div>
  </body>
</html>`;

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
      `${SUPABASE_URL}/rest/v1/admin_users?email=eq.${encodeURIComponent(email)}&select=id,username,email&limit=1`,
      { headers: sbHeaders(), timeout: 8000 }
    );
    const admin = Array.isArray(rows) ? rows[0] : null;
    if (!admin || !RESEND_API_KEY) return res.json(genericMsg);

    const code = String(crypto.randomInt(100000, 1000000));
    const expiresAt = new Date(Date.now() + CODE_TTL_MS).toISOString();

    await axios.post(
      `${SUPABASE_URL}/rest/v1/admin_password_resets`,
      {
        admin_id: String(admin.id),
        code_hash: hashSecret(code),
        expires_at: expiresAt,
        used: false,
      },
      { headers: sbHeaders(), timeout: 8000 }
    );

    await sendResendEmail({
      to: admin.email,
      subject: `${BRAND_NAME} — Admin Password Reset Code`,
      text: `Your 6-digit password reset code is: ${code}\n\nThis code expires in 10 minutes. If you did not request this, ignore this email.`,
      html: buildResetEmailHtml(code),
    });

    pushAuditLog({
      event: 'ADMIN_RESET_CODE_SENT',
      name: admin.username,
      role: 'admin',
      ip: req.ip,
      timestamp: new Date().toISOString(),
    });
    return res.json(genericMsg);
  } catch (error) {
    console.error('Forgot Password Error:', error.response?.data || error.message);
    return res.json(genericMsg);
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
    clearLockout(lockKey);
    pushAuditLog({ event: 'ADMIN_PASSWORD_RESET_OK', name: admin.username, role: 'admin', ip: req.ip, timestamp });

    // Non-blocking security alert email
    sendResendEmail({
      to: admin.email || email,
      subject: `${BRAND_NAME} — Admin Password Changed`,
      text: `Your ${BRAND_NAME} admin password was changed at ${timestamp} from IP ${req.ip || 'Unknown'}. All previous sessions have been signed out.`,
      html: buildPasswordChangedEmailHtml(req.ip, timestamp),
    }).catch((err) => console.error('Reset Alert Email Error:', err.response?.data || err.message));

    return res.json({ ok: true, message: 'Password updated. All old sessions have been signed out.' });
  } catch (error) {
    console.error('Reset Password Error:', error.response?.data || error.message);
    return res.status(500).json({ error: 'Could not reset password right now.' });
  }
});

export default router;