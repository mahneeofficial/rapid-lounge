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
const VERCEL_WEBHOOK_SECRET = process.env.VERCEL_DEPLOY_WEBHOOK_SECRET || '';
const QR_SIGNING_SECRET =
  process.env.QR_SIGNING_SECRET ||
  process.env.SESSION_SECRET ||
  process.env.ADMIN_KEY ||
  'rapid-lounge-voi-qr-fallback-secret';

const ALL_PUSH_ROLES = [
  'customer',
  'admin',
  'waiter',
  'bartender',
  'chef',
  'cashier',
  'housekeeping',
  'bouncer',
];

const CALL_WAITER_COOLDOWN_MS = 45 * 1000;
const callCooldownByTable = new Map();

setInterval(() => {
  const now = Date.now();
  for (const [k, exp] of callCooldownByTable.entries()) {
    if (now > exp) callCooldownByTable.delete(k);
  }
}, 5 * 60 * 1000).unref();

function escapeHtml(value = '') {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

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

function safeEqual(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length !== bufB.length) return false;
  try {
    return crypto.timingSafeEqual(bufA, bufB);
  } catch {
    return false;
  }
}

function classifyOrderPayment(order) {
  const st = String(order?.status || '').toUpperCase();
  if (
    st.includes('NO-SHOW') ||
    st.includes('CANCELLED') ||
    st.includes('VOIDED') ||
    st.includes('RELEASED')
  ) {
    return 'excluded';
  }
  if (
    st.includes('VERIFY SMS') ||
    st.includes('PENDING') ||
    st.includes('AWAITING') ||
    st.includes('UNVERIFIED')
  ) {
    return 'pending';
  }

  const method = String(order?.payment_method || '').toUpperCase();
  const desc = String(order?.unit_booked || order?.items_description || '').toUpperCase();

  if (method.includes('CARD') || method.includes('PDQ') || st.includes('CARD') || st.includes('PDQ')) {
    return 'card';
  }
  if (method.includes('CASH') || st.includes('CASH') || desc.includes('[CASH:')) {
    return 'cash';
  }
  if (
    method.includes('MPESA') ||
    method.includes('M-PESA') ||
    st.includes('PAID') ||
    st.includes('MPESA') ||
    st.includes('M-PESA') ||
    st.includes('DELIVERED') ||
    st.includes('COMPLETED') ||
    st.includes('DISPATCHED') ||
    st.includes('ASSIGNED')
  ) {
    return 'mpesa';
  }
  return 'pending';
}

const fmtKes = (n) => `KES ${Number(n || 0).toLocaleString()}`;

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

  if (!tableCode) return res.status(400).json({ error: 'Table code is required.' });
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
  pushAuditLog({ event: 'QR_CALL_WAITER', tableCode, reason, ip: req.ip, timestamp: new Date().toISOString() });

  const payload = {
    title: `Table ${tableCode} Needs a Waiter`,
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
  if (!RESEND_API_KEY) return { ok: false, error: 'RESEND_API_KEY is not configured on the server.' };
  if (!recipient) return { ok: false, error: 'No recipient email configured (set ZREPORT_EMAIL_TO or ADMIN_EMAIL).' };
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) return { ok: false, error: 'Supabase service credentials are missing.' };

  const dateStr = reportDate || new Date().toISOString().slice(0, 10);
  const [ordersRes, resvRes, expRes] = await Promise.all([
    axios.get(
      `${SUPABASE_URL}/rest/v1/orders?select=total_amount,status,payment_method,unit_booked,created_at&order=id.desc&limit=500`,
      { headers: sbHeaders(), timeout: 8000 }
    ),
    axios.get(
      `${SUPABASE_URL}/rest/v1/reservations?select=total_amount,status,payment_status,date&order=id.desc&limit=300`,
      { headers: sbHeaders(), timeout: 8000 }
    ),
    axios.get(
      `${SUPABASE_URL}/rest/v1/expenses?expense_date=eq.${encodeURIComponent(dateStr)}&select=amount`,
      { headers: sbHeaders(), timeout: 8000 }
    ),
  ]);

  const orders = (Array.isArray(ordersRes.data) ? ordersRes.data : []).filter(
    (o) => !o.created_at || String(o.created_at).slice(0, 10) === dateStr
  );
  const reservations = (Array.isArray(resvRes.data) ? resvRes.data : []).filter(
    (r) => !r.date || String(r.date).slice(0, 10) === dateStr
  );
  const expenses = Array.isArray(expRes.data) ? expRes.data : [];

  let mpesaOrders = 0;
  let cashOrders = 0;
  let cardOrders = 0;
  let pendingOrders = 0;
  for (const o of orders) {
    const amt = Number(o.total_amount || 0);
    const bucket = classifyOrderPayment(o);
    if (bucket === 'cash') cashOrders += amt;
    else if (bucket === 'card') cardOrders += amt;
    else if (bucket === 'mpesa') mpesaOrders += amt;
    else if (bucket === 'pending') pendingOrders += amt;
  }

  let bookingRev = 0;
  for (const r of reservations) {
    const st = String(r.status || '').toUpperCase();
    const paySt = String(r.payment_status || '').toUpperCase();
    if (st.includes('CANCEL') || st.includes('NO-SHOW') || st.includes('RELEASED') || st.includes('VOID')) {
      continue;
    }
    const amt = Number(r.total_amount || 0);
    if (st.includes('PENDING') || paySt.includes('VERIFY SMS') || paySt.includes('UNVERIFIED')) {
      pendingOrders += amt;
    } else {
      bookingRev += amt;
    }
  }

  const totalExpenses = expenses.reduce((s, e) => s + Number(e.amount || 0), 0);
  const grossRevenue = mpesaOrders + cashOrders + cardOrders + bookingRev;
  const netProfit = grossRevenue - totalExpenses;

  const html = `
<div style="font-family:Arial,sans-serif;background:#09090b;color:#f4f4f5;padding:24px;border-radius:16px;max-width:560px;margin:auto;">
<h2 style="color:#f59e0b;margin:0 0 4px;">${escapeHtml(BRAND_NAME)} — Z-Report</h2>
<p style="color:#a1a1aa;margin:0 0 18px;font-size:13px;">Report Date: <strong>${escapeHtml(dateStr)}</strong></p>
<table style="width:100%;border-collapse:collapse;font-size:14px;">
<tr><td style="padding:8px 0;border-bottom:1px solid #27272a;">Cash Bar Orders</td><td style="text-align:right;color:#fbbf24;font-weight:bold;">${fmtKes(cashOrders)}</td></tr>
<tr><td style="padding:8px 0;border-bottom:1px solid #27272a;">M-Pesa Bar Orders</td><td style="text-align:right;color:#34d399;font-weight:bold;">${fmtKes(mpesaOrders)}</td></tr>
<tr><td style="padding:8px 0;border-bottom:1px solid #27272a;">Card (PDQ) Orders</td><td style="text-align:right;color:#38bdf8;font-weight:bold;">${fmtKes(cardOrders)}</td></tr>
<tr><td style="padding:8px 0;border-bottom:1px solid #27272a;">Confirmed Bookings</td><td style="text-align:right;font-weight:bold;">${fmtKes(bookingRev)}</td></tr>
<tr><td style="padding:8px 0;border-bottom:1px solid #27272a;">Pending / Unverified</td><td style="text-align:right;color:#f87171;">${fmtKes(pendingOrders)}</td></tr>
<tr><td style="padding:8px 0;border-bottom:1px solid #27272a;">Expenses (${escapeHtml(dateStr)})</td><td style="text-align:right;color:#f87171;">-${fmtKes(totalExpenses)}</td></tr>
<tr><td style="padding:12px 0;font-size:16px;font-weight:bold;color:#f59e0b;">Estimated Net Profit</td><td style="text-align:right;font-size:16px;font-weight:bold;color:#f59e0b;">${fmtKes(netProfit)}</td></tr>
</table>
<p style="margin:18px 0 0;font-size:11px;color:#71717a;">Gross Confirmed Revenue: ${fmtKes(grossRevenue)} · Sent automatically by ${escapeHtml(BRAND_NAME)}</p>
</div>`;

  await axios.post(
    'https://api.resend.com/emails',
    { from: RESET_FROM_EMAIL, to: [recipient], subject: `${BRAND_NAME} Z-Report (${dateStr}) · Net ${fmtKes(netProfit)}`, html },
    { headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' }, timeout: 8000 }
  );

  return { ok: true, date: dateStr, recipient, grossRevenue, totalExpenses, netProfit };
}

router.post('/api/zreport/send', requireAdminSession, smallJson, async (req, res) => {
  try {
    const result = await sendDailyZReportEmail(req.body?.date, req.body?.to);
    if (!result.ok) return res.status(400).json(result);
    pushAuditLog({ event: 'ZREPORT_EMAIL_SENT', name: req.admin.username, role: 'admin', date: result.date, timestamp: new Date().toISOString() });
    res.json(result);
  } catch (err) {
    console.error('Z-Report Email Error:', err.response?.data || err.message);
    res.status(500).json({ ok: false, error: 'Failed to send Z-Report email.' });
  }
});

export async function sendKitchenDigestEmail({ date, to, lowStockItems, wastedItems, totalWasteLoss } = {}) {
  const recipient = String(to || ZREPORT_EMAIL_TO || '').trim();
  if (!RESEND_API_KEY) return { ok: false, error: 'RESEND_API_KEY is not configured on the server.' };
  if (!recipient) return { ok: false, error: 'No recipient email configured (set ZREPORT_EMAIL_TO or ADMIN_EMAIL).' };

  const dateStr = date || new Date().toISOString().slice(0, 10);
  let lowList = Array.isArray(lowStockItems) ? lowStockItems : null;
  let wasteList = Array.isArray(wastedItems) ? wastedItems : null;

  if ((!lowList || !wasteList) && SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY) {
    const logRes = await axios.get(
      `${SUPABASE_URL}/rest/v1/kitchen_logs?log_date=eq.${encodeURIComponent(dateStr)}&select=*`,
      { headers: sbHeaders(), timeout: 8000 }
    );
    const rows = Array.isArray(logRes.data) ? logRes.data : [];
    lowList = rows
      .map((r) => ({
        name: r.name,
        category: r.category,
        remaining: Math.max(0, Number(r.opening || 0) + Number(r.added || 0) - Number(r.sold || 0) - Number(r.wasted || 0)),
        parLevel: Number(r.par_level ?? 5),
      }))
      .filter((r) => r.remaining <= r.parLevel);
    wasteList = rows
      .filter((r) => Number(r.wasted || 0) > 0)
      .map((r) => ({
        name: r.name,
        wasted: Number(r.wasted || 0),
        wasteLoss: Number(r.wasted || 0) * Number(r.unit_cost || 0),
        reason: r.waste_reason || '-',
      }));
  }

  lowList = lowList || [];
  wasteList = wasteList || [];
  const wasteTotal = Number(totalWasteLoss ?? wasteList.reduce((s, w) => s + Number(w.wasteLoss || 0), 0));

  const lowRows = lowList.length
    ? lowList
        .map(
          (i) =>
            `<tr><td style="padding:6px 0;border-bottom:1px solid #27272a;">${escapeHtml(i.name)}<br/><small style="color:#a1a1aa;">${escapeHtml(i.category || '')}</small></td><td style="text-align:right;color:#fbbf24;font-weight:bold;">${Number(i.remaining || 0)}</td><td style="text-align:right;color:#a1a1aa;">${Number(i.parLevel || 0)}</td></tr>`
        )
        .join('')
    : '<tr><td colspan="3" style="padding:8px 0;color:#a1a1aa;">All items are above par level.</td></tr>';

  const wasteRows = wasteList.length
    ? wasteList
        .map(
          (i) =>
            `<tr><td style="padding:6px 0;border-bottom:1px solid #27272a;">${escapeHtml(i.name)}<br/><small style="color:#a1a1aa;">${escapeHtml(i.reason || '')}</small></td><td style="text-align:right;">${Number(i.wasted || 0)}</td><td style="text-align:right;color:#f87171;font-weight:bold;">${fmtKes(i.wasteLoss)}</td></tr>`
        )
        .join('')
    : '<tr><td colspan="3" style="padding:8px 0;color:#a1a1aa;">No wastage recorded for this date.</td></tr>';

  const html = `
<div style="font-family:Arial,sans-serif;background:#09090b;color:#f4f4f5;padding:24px;border-radius:16px;max-width:580px;margin:auto;">
<h2 style="color:#f59e0b;margin:0 0 4px;">${escapeHtml(BRAND_NAME)} Low-Stock &amp; Wastage Digest</h2>
<p style="color:#a1a1aa;margin:0 0 18px;font-size:13px;">Shift Date: <strong>${escapeHtml(dateStr)}</strong></p>
<h3 style="color:#fbbf24;font-size:14px;margin:16px 0 6px;">Low-Stock Alerts (${lowList.length})</h3>
<table style="width:100%;border-collapse:collapse;font-size:13px;">
<thead><tr style="color:#a1a1aa;font-size:11px;"><th style="text-align:left;">Item</th><th style="text-align:right;">Left</th><th style="text-align:right;">Par</th></tr></thead>
<tbody>${lowRows}</tbody>
</table>
<h3 style="color:#f87171;font-size:14px;margin:20px 0 6px;">Wastage &amp; Breakage (${wasteList.length}) — Total ${fmtKes(wasteTotal)}</h3>
<table style="width:100%;border-collapse:collapse;font-size:13px;">
<thead><tr style="color:#a1a1aa;font-size:11px;"><th style="text-align:left;">Item &amp; Reason</th><th style="text-align:right;">Qty</th><th style="text-align:right;">Loss</th></tr></thead>
<tbody>${wasteRows}</tbody>
</table>
<p style="margin:18px 0 0;font-size:11px;color:#71717a;">Sent automatically by ${escapeHtml(BRAND_NAME)}</p>
</div>`;

  await axios.post(
    'https://api.resend.com/emails',
    { from: RESET_FROM_EMAIL, to: [recipient], subject: `${BRAND_NAME} Stock & Waste Digest (${dateStr}) — ${lowList.length} low, ${fmtKes(wasteTotal)} waste`, html },
    { headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' }, timeout: 8000 }
  );

  return { ok: true, date: dateStr, recipient, lowCount: lowList.length, wasteCount: wasteList.length, totalWasteLoss: wasteTotal };
}

router.post('/api/kitchen/send-digest', requireAdminSession, smallJson, async (req, res) => {
  try {
    const result = await sendKitchenDigestEmail(req.body || {});
    if (!result.ok) return res.status(400).json(result);
    pushAuditLog({ event: 'KITCHEN_DIGEST_SENT', name: req.admin.username, role: 'admin', date: result.date, timestamp: new Date().toISOString() });
    res.json(result);
  } catch (err) {
    console.error('Kitchen Digest Email Error:', err.response?.data || err.message);
    res.status(500).json({ ok: false, error: 'Failed to send kitchen digest email.' });
  }
});

router.post('/api/webhooks/vercel-deploy', smallJson, async (req, res) => {
  if (!VERCEL_WEBHOOK_SECRET) {
    return res.status(503).json({ ok: false, error: 'VERCEL_DEPLOY_WEBHOOK_SECRET is not configured.' });
  }
  const bearer = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
  const provided = String(req.headers['x-webhook-secret'] || req.query.secret || bearer || '').trim();
  if (!safeEqual(provided, VERCEL_WEBHOOK_SECRET)) {
    return res.status(403).json({ ok: false, error: 'Invalid webhook secret.' });
  }

  const projectName = String(req.body?.payload?.name || BRAND_NAME).slice(0, 80);
  const deployUrl = String(req.body?.payload?.url || '').slice(0, 200);
  const payload = {
    title: `${BRAND_NAME} Updated`,
    body: `A new version of ${projectName} is live. Open or refresh to get the latest features.`,
    url: '/',
    tag: 'rapid-lounge-app-update',
  };

  await Promise.allSettled(ALL_PUSH_ROLES.map((targetRole) => sendPushNotifications({ ...payload, targetRole })));
  pushAuditLog({ event: 'VERCEL_DEPLOY_PUSH_SENT', projectName, deployUrl, timestamp: new Date().toISOString() });
  res.json({ ok: true, broadcastedTo: ALL_PUSH_ROLES.length });
});

export default router;