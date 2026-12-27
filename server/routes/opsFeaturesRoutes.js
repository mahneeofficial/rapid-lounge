import express from 'express';
import crypto from 'crypto';
import axios from 'axios';
import { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, sbHeaders } from '../config.js';
import { requireAdminSession } from '../middleware.js';
import { pushAuditLog } from '../store.js';
import { sendPushNotifications } from './pushRoutes.js';

const router = express.Router();
const smallJson = express.json({ limit: '64kb' });

const RESEND_API_KEY = process.env.RESEND_API_KEY || '';
const RESET_FROM_EMAIL = process.env.RESET_FROM_EMAIL || 'Rapid Lounge <onboarding@resend.dev>';
const ZREPORT_EMAIL_TO = process.env.ZREPORT_EMAIL_TO || process.env.ADMIN_EMAIL || '';
const BRAND_NAME = process.env.BRAND_NAME || 'Rapid Lounge Voi';
const FRONTEND_URL = (process.env.FRONTEND_URL || 'https://rapid-lounge.vercel.app').replace(/\/+$/, '');
const QR_SIGNING_SECRET =
  process.env.QR_SIGNING_SECRET ||
  process.env.SESSION_SECRET ||
  process.env.ADMIN_KEY ||
  'rapid-lounge-voi-qr-fallback-secret';

const CALL_WAITER_COOLDOWN_MS = 45 * 1000;
const callCooldownByTable = new Map();

function signTableCode(tableCode) {
  const clean = String(tableCode || '').trim().toUpperCase().slice(0, 30);
  const sig = crypto
    .createHmac('sha256', QR_SIGNING_SECRET)
    .update(`rl-table:${clean}`)
    .digest('hex')
    .slice(0, 16);
  return { table: clean, sig };
}

function verifyTableSignature(tableCode, providedSig) {
  const clean = String(tableCode || '').trim().toUpperCase().slice(0, 30);
  const sig = String(providedSig || '').trim().toLowerCase();
  if (!clean || !sig || sig.length !== 16) return false;
  const expected = signTableCode(clean).sig;
  try {
    return crypto.timingSafeEqual(Buffer.from(sig, 'utf8'), Buffer.from(expected, 'utf8'));
  } catch {
    return false;
  }
}

router.post('/api/qr/sign', requireAdminSession, smallJson, (req, res) => {
  const rawTable = String(req.body?.tableCode || '').trim().toUpperCase().slice(0, 30);
  if (!rawTable) return res.status(400).json({ error: 'tableCode is required.' });
  const { table, sig } = signTableCode(rawTable);
  const url = `${FRONTEND_URL}/?table=${encodeURIComponent(table)}&sig=${encodeURIComponent(sig)}`;
  res.json({ ok: true, table, sig, url });
});

router.post('/api/qr/call-waiter', smallJson, async (req, res) => {
  const tableCode = String(req.body?.tableCode || '').trim().toUpperCase().slice(0, 30);
  const sig = String(req.body?.sig || '').trim();
  const reason = String(req.body?.reason || 'Assistance requested').trim().slice(0, 80);

  if (!tableCode) {
    return res.status(400).json({ error: 'Table code is required.' });
  }
  if (!verifyTableSignature(tableCode, sig)) {
    return res.status(403).json({
      error: 'Invalid or missing table QR signature. Please scan the QR code on your table.',
    });
  }

  const now = Date.now();
  const waitMs = (callCooldownByTable.get(tableCode) || 0) - now;
  if (waitMs > 0) {
    const secs = Math.ceil(waitMs / 1000);
    return res.status(429).json({
      error: `A waiter was just notified for ${tableCode}. Please wait ${secs}s before pinging again.`,
    });
  }

  callCooldownByTable.set(tableCode, now + CALL_WAITER_COOLDOWN_MS);
  pushAuditLog({
    event: 'QR_CALL_WAITER',
    tableCode,
    reason,
    ip: req.ip,
    timestamp: new Date().toISOString(),
  });

  const payload = {
    title: `🔔 Table ${tableCode} Needs a Waiter`,
    body: reason,
    url: '/#waiter',
    tag: `call-waiter-${tableCode}`,
  };

  await Promise.allSettled([
    sendPushNotifications({ ...payload, targetRole: 'waiter' }),
    sendPushNotifications({ ...payload, targetRole: 'admin' }),
  ]);

  res.json({ ok: true, table: tableCode, message: `Waiter notified for ${tableCode}.` });
});

export async function sendDailyZReportEmail(reportDate, overrideRecipient) {
  const recipient = String(overrideRecipient || ZREPORT_EMAIL_TO || '').trim();
  if (!RESEND_API_KEY) {
    return { ok: false, error: 'RESEND_API_KEY is not configured on the server.' };
  }
  if (!recipient) {
    return { ok: false, error: 'No recipient email configured (set ZREPORT_EMAIL_TO or ADMIN_EMAIL).' };
  }
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    return { ok: false, error: 'Supabase service credentials are missing.' };
  }

  const dateStr = reportDate || new Date().toISOString().slice(0, 10);

  const [ordersRes, resvRes, expRes] = await Promise.all([
    axios.get(`${SUPABASE_URL}/rest/v1/orders?select=total_amount,status,created_at&order=id.desc&limit=500`, {
      headers: sbHeaders(),
      timeout: 8000,
    }),
    axios.get(`${SUPABASE_URL}/rest/v1/reservations?select=total_amount,status,date&order=id.desc&limit=300`, {
      headers: sbHeaders(),
      timeout: 8000,
    }),
    axios.get(`${SUPABASE_URL}/rest/v1/expenses?expense_date=eq.${encodeURIComponent(dateStr)}&select=amount`, {
      headers: sbHeaders(),
      timeout: 8000,
    }),
  ]);

  const orders = (Array.isArray(ordersRes.data) ? ordersRes.data : []).filter(
    (o) => !o.created_at || String(o.created_at).slice(0, 10) === dateStr
  );
  const reservations = (Array.isArray(resvRes.data) ? resvRes.data : []).filter(
    (r) => r.status !== 'Cancelled' && (!r.date || String(r.date).slice(0, 10) === dateStr)
  );
  const expenses = Array.isArray(expRes.data) ? expRes.data : [];

  let mpesaOrders = 0;
  let cashOrders = 0;
  let pendingOrders = 0;
  for (const o of orders) {
    const amt = Number(o.total_amount || 0);
    const st = String(o.status || '').toUpperCase();
    if (st.includes('CASH')) cashOrders += amt;
    else if (st.includes('PAID')) mpesaOrders += amt;
    else pendingOrders += amt;
  }

  const bookingRev = reservations.reduce((s, r) => s + Number(r.total_amount || 0), 0);
  const totalExpenses = expenses.reduce((s, e) => s + Number(e.amount || 0), 0);
  const grossRevenue = mpesaOrders + cashOrders + bookingRev;
  const netProfit = grossRevenue - totalExpenses;

  const fmt = (n) => `KES ${Number(n || 0).toLocaleString()}`;
  const html = `
    <div style="font-family:Arial,sans-serif;background:#09090b;color:#f4f4f5;padding:24px;border-radius:16px;max-width:560px;margin:auto;">
      <h2 style="color:#f59e0b;margin:0 0 4px;">${BRAND_NAME} — Z-Report</h2>
      <p style="color:#a1a1aa;margin:0 0 18px;font-size:13px;">Report Date: <strong>${dateStr}</strong></p>
      <table style="width:100%;border-collapse:collapse;font-size:14px;">
        <tr><td style="padding:8px 0;border-bottom:1px solid #27272a;">M-Pesa Bar Orders</td><td style="text-align:right;color:#34d399;font-weight:bold;">${fmt(mpesaOrders)}</td></tr>
        <tr><td style="padding:8px 0;border-bottom:1px solid #27272a;">Cash Bar Orders</td><td style="text-align:right;color:#fbbf24;font-weight:bold;">${fmt(cashOrders)}</td></tr>
        <tr><td style="padding:8px 0;border-bottom:1px solid #27272a;">VIP &amp; Room Bookings</td><td style="text-align:right;font-weight:bold;">${fmt(bookingRev)}</td></tr>
        <tr><td style="padding:8px 0;border-bottom:1px solid #27272a;">Pending / Unpaid</td><td style="text-align:right;color:#f87171;">${fmt(pendingOrders)}</td></tr>
        <tr><td style="padding:8px 0;border-bottom:1px solid #27272a;">Expenses (${dateStr})</td><td style="text-align:right;color:#f87171;">- ${fmt(totalExpenses)}</td></tr>
        <tr><td style="padding:12px 0;font-size:16px;font-weight:bold;color:#f59e0b;">Estimated Net Profit</td><td style="text-align:right;font-size:16px;font-weight:bold;color:#f59e0b;">${fmt(netProfit)}</td></tr>
      </table>
      <p style="margin:18px 0 0;font-size:11px;color:#71717a;">Gross Revenue: ${fmt(grossRevenue)} • Sent automatically by ${BRAND_NAME}</p>
    </div>
  `;

  await axios.post(
    'https://api.resend.com/emails',
    {
      from: RESET_FROM_EMAIL,
      to: [recipient],
      subject: `${BRAND_NAME} Z-Report (${dateStr}) — Net ${fmt(netProfit)}`,
      html,
    },
    {
      headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      timeout: 8000,
    }
  );

  return { ok: true, date: dateStr, recipient, grossRevenue, totalExpenses, netProfit };
}

router.post('/api/zreport/send', requireAdminSession, smallJson, async (req, res) => {
  try {
    const result = await sendDailyZReportEmail(req.body?.date, req.body?.to);
    if (!result.ok) return res.status(400).json(result);
    pushAuditLog({
      event: 'ZREPORT_EMAIL_SENT',
      name: req.admin.username,
      role: 'admin',
      date: result.date,
      timestamp: new Date().toISOString(),
    });
    res.json(result);
  } catch (err) {
    console.error('Z-Report Email Error:', err.response?.data || err.message);
    res.status(500).json({ ok: false, error: 'Failed to send Z-Report email.' });
  }
});

export default router;