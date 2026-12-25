import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import axios from 'axios';
import cors from 'cors';
import {
  hashSecret,
  verifySecret,
  signSessionToken,
  verifySessionToken,
  checkIdempotency,
  saveIdempotency,
  computeVerifiedTotal,
} from './security.js';

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use((req, res, next) => {
  req.requestId = crypto.randomUUID();
  res.setHeader('X-Request-ID', req.requestId);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '0');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
  next();
});

const ALLOWED_ORIGINS = (
  process.env.ALLOWED_ORIGINS ||
  'http://localhost:5173,http://127.0.0.1:5173,https://rapid-lounge.vercel.app,https://rapid-lounge.onrender.com'
)
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || ALLOWED_ORIGINS.includes(origin.replace(/\/+$/, ''))) return callback(null, true);
      return callback(new Error('Blocked by CORS policy'));
    },
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-admin-key', 'x-idempotency-key'],
  })
);

const smallJson = express.json({ limit: '100kb' });
const aiJson = express.json({ limit: '5mb' });

const PORT = process.env.PORT || 5000;
const ADMIN_API_KEY = process.env.ADMIN_API_KEY || '';
const SUPABASE_URL = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const CONSUMER_KEY = process.env.SAF_CONSUMER_KEY;
const CONSUMER_SECRET = process.env.SAF_CONSUMER_SECRET;
const PASSKEY = process.env.SAF_PASSKEY;
const SHORTCODE = process.env.SAF_SHORTCODE || '1346033';
const TILL_NUMBER = process.env.SAF_TILL_NUMBER || '1815773';
const CALLBACK_URL = process.env.SAF_CALLBACK_URL || 'https://rapid-lounge.onrender.com/api/callback';
const MPESA_BASE_URL = 'https://api.safaricom.co.ke';
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

const MAX_AUDIT_LOGS = 500;
const MAX_CALLBACK_RECORDS = 1000;
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 5 * 60 * 1000;
const ACTIVE_SESSION_WINDOW_MS = 2 * 60 * 1000;
const ADMIN_WRITABLE_TABLES = new Set([
  'menu_items',
  'inventory_units',
  'lounge_settings',
  'orders',
  'reservations',
  'waiters',
  'events',
]);

const auditLogs = [];
const callbackResults = new Map();
const rateLimitStore = new Map();
const loginLockouts = new Map();

const sbHeaders = () => ({
  apikey: SUPABASE_SERVICE_ROLE_KEY,
  Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
  'Content-Type': 'application/json',
});

function pushAuditLog(entry) {
  auditLogs.push(entry);
  if (auditLogs.length > MAX_AUDIT_LOGS) auditLogs.shift();
  if (SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY) {
    axios
      .post(
        `${SUPABASE_URL}/rest/v1/audit_logs`,
        { event: entry.event, actor: entry.name || entry.phone || 'system', role: entry.role || null, details: entry },
        { headers: sbHeaders(), timeout: 5000 }
      )
      .catch(() => {});
  }
}

function setCallbackResult(id, value) {
  if (callbackResults.size >= MAX_CALLBACK_RECORDS) {
    const oldestKey = callbackResults.keys().next().value;
    if (oldestKey) callbackResults.delete(oldestKey);
  }
  callbackResults.set(id, value);
}

const maskPhone = (p = '') => (String(p).length >= 8 ? `${String(p).slice(0, 4)}****${String(p).slice(-3)}` : '***');

function createRateLimiter(maxRequests, windowMs, label) {
  return (req, res, next) => {
    const key = `${label}:${req.ip || 'unknown'}`;
    const now = Date.now();
    const record = rateLimitStore.get(key) || { count: 0, resetAt: now + windowMs };
    if (now > record.resetAt) {
      record.count = 0;
      record.resetAt = now + windowMs;
    }
    record.count += 1;
    rateLimitStore.set(key, record);
    if (record.count > maxRequests) {
      res.setHeader('Retry-After', String(Math.ceil((record.resetAt - now) / 1000)));
      return res.status(429).json({ error: 'Too many requests. Please wait a moment and retry.' });
    }
    next();
  };
}

setInterval(() => {
  const now = Date.now();
  for (const [k, v] of rateLimitStore.entries()) if (now > v.resetAt) rateLimitStore.delete(k);
  for (const [k, v] of loginLockouts.entries()) {
    if (v.lockedUntil && now > v.lockedUntil + LOCKOUT_MS) loginLockouts.delete(k);
  }
}, 60_000).unref();

const stkLimiter = createRateLimiter(5, 60_000, 'stk');
const queryLimiter = createRateLimiter(30, 60_000, 'query');
const aiLimiter = createRateLimiter(12, 60_000, 'ai');
const loginLimiter = createRateLimiter(10, 15 * 60_000, 'login');

function checkLockout(lockKey) {
  const lock = loginLockouts.get(lockKey) || { attempts: 0, lockedUntil: 0 };
  if (lock.lockedUntil > Date.now()) {
    const secs = Math.ceil((lock.lockedUntil - Date.now()) / 1000);
    return { locked: true, message: `Account temporarily locked. Try again in ${Math.floor(secs / 60)}m ${secs % 60}s.` };
  }
  return { locked: false, lock };
}

function recordFail(lockKey, lock) {
  const next = lock.attempts + 1;
  const lockedUntil = next >= MAX_FAILED_ATTEMPTS ? Date.now() + LOCKOUT_MS : 0;
  loginLockouts.set(lockKey, { attempts: next, lockedUntil });
  return lockedUntil
    ? 'Too many failed attempts. Locked for 5 minutes.'
    : `Invalid credentials. ${MAX_FAILED_ATTEMPTS - next} attempt(s) left.`;
}

function requireAdminKey(req, res, next) {
  if (!ADMIN_API_KEY) return res.status(503).json({ error: 'ADMIN_API_KEY is not configured.' });
  if (!verifySecret(String(req.headers['x-admin-key'] || ''), ADMIN_API_KEY)) {
    return res.status(401).json({ error: 'Unauthorized.' });
  }
  next();
}

function requireAdminSession(req, res, next) {
  const apiKey = String(req.headers['x-admin-key'] || '');
  if (ADMIN_API_KEY && apiKey && verifySecret(apiKey, ADMIN_API_KEY)) {
    req.admin = { username: 'api-key', role: 'admin' };
    return next();
  }
  const auth = String(req.headers.authorization || '');
  const payload = verifySessionToken(auth.startsWith('Bearer ') ? auth.slice(7).trim() : '');
  if (!payload || payload.role !== 'admin') {
    return res.status(401).json({ error: 'Admin session expired or unauthorized.' });
  }
  req.admin = payload;
  next();
}

function requireStaffAuth(req, res, next) {
  const auth = String(req.headers.authorization || '');
  const payload = verifySessionToken(auth.startsWith('Bearer ') ? auth.slice(7).trim() : '');
  if (!payload) return res.status(401).json({ error: 'Session expired or invalid.' });
  req.staff = payload;
  next();
}

// Production-only: strictly requires cartItems or unitBooking and verifies prices from Supabase.
async function resolveVerifiedAmount(body) {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error('Server price verification is unavailable (database credentials missing).');
  }
  if (Array.isArray(body?.cartItems) && body.cartItems.length > 0) {
    const { data: rows } = await axios.get(`${SUPABASE_URL}/rest/v1/menu_items?select=id,price`, {
      headers: sbHeaders(),
      timeout: 8000,
    });
    const catalog = new Map((rows || []).map((r) => [String(r.id), Number(r.price)]));
    return computeVerifiedTotal(body.cartItems, catalog);
  }
  if (body?.unitBooking?.unitId) {
    const id = encodeURIComponent(String(body.unitBooking.unitId));
    const { data: rows } = await axios.get(
      `${SUPABASE_URL}/rest/v1/inventory_units?or=(id.eq.${id},unit_id.eq.${id})&select=price,category&limit=1`,
      { headers: sbHeaders(), timeout: 8000 }
    );
    const unit = Array.isArray(rows) ? rows[0] : null;
    if (!unit) throw new Error('Selected table or room not found.');
    const qty =
      unit.category === 'room'
        ? Math.max(1, Math.min(30, Math.floor(Number(body.unitBooking.nights) || 1)))
        : Math.max(1, Math.min(50, Math.floor(Number(body.unitBooking.seats) || 1)));
    return Math.round(Number(unit.price)) * qty;
  }
  throw new Error('Unverified payment rejected: cartItems or unitBooking is required.');
}

process.on('uncaughtException', (err) => console.error('❌ Uncaught Exception:', err));
process.on('unhandledRejection', (reason) => console.error('❌ Unhandled Rejection:', reason));

function formatPhoneNumber(phone = '') {
  const c = String(phone).replace(/\D/g, '');
  if (c.startsWith('2540') && c.length === 13) return `254${c.slice(4)}`;
  if (c.startsWith('254') && c.length === 12) return c;
  if (c.startsWith('0') && c.length === 10) return `254${c.slice(1)}`;
  if ((c.startsWith('7') || c.startsWith('1')) && c.length === 9) return `254${c}`;
  return c;
}

const isValidKenyanMpesaPhone = (p) => /^254(7\d{8}|1\d{8})$/.test(p);

function getTimestamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

async function getAccessToken(req, res, next) {
  try {
    const auth = Buffer.from(`${CONSUMER_KEY}:${CONSUMER_SECRET}`).toString('base64');
    const r = await axios.get(`${MPESA_BASE_URL}/oauth/v1/generate?grant_type=client_credentials`, {
      headers: { Authorization: `Basic ${auth}` },
      timeout: 10000,
    });
    req.accessToken = r.data.access_token;
    next();
  } catch (error) {
    console.error('Safaricom Token Error:', error.response?.data || error.message);
    res.status(500).json({ error: 'Failed to authenticate with Safaricom' });
  }
}

app.get('/', (req, res) => res.json({ status: 'ok', service: 'Rapid Lounge Voi Backend', aiReady: Boolean(GEMINI_API_KEY) }));
app.get('/healthz', (req, res) => res.status(200).send('OK'));

app.post('/api/admin/hash-pin', requireAdminKey, smallJson, (req, res) => {
  const value = String(req.body?.value || '').trim();
  if (value.length < 4 || value.length > 100) return res.status(400).json({ error: 'Value must be 4–100 characters.' });
  res.json({ hash: hashSecret(value) });
});

app.post('/api/admin/login', loginLimiter, smallJson, async (req, res) => {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) return res.status(503).json({ error: 'Server-side auth is not configured yet.' });
  const identifier = String(req.body?.identifier || '').trim().slice(0, 120);
  const password = String(req.body?.password || '').trim().slice(0, 120);
  if (!identifier || !password) return res.status(400).json({ error: 'Please enter both username/email and password.' });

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
    loginLockouts.delete(lockKey);
    const sessionToken = signSessionToken({ id: admin.id, username: admin.username, role: 'admin' });
    pushAuditLog({ event: 'ADMIN_LOGIN_OK', name: admin.username, role: 'admin', timestamp: new Date().toISOString() });
    res.json({
      id: admin.id,
      username: admin.username,
      email: admin.email,
      totp_enabled: Boolean(admin.totp_enabled),
      totp_secret: admin.totp_secret || '',
      sessionToken,
    });
  } catch (error) {
    console.error('Admin Login Error:', error.response?.data || error.message);
    res.status(500).json({ error: 'Connection error verifying admin credentials.' });
  }
});

// Protected Admin write proxy for locked-down Supabase tables
app.post('/api/admin/table/:table', requireAdminSession, smallJson, async (req, res) => {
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

app.patch('/api/admin/table/:table', requireAdminSession, smallJson, async (req, res) => {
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

app.delete('/api/admin/table/:table', requireAdminSession, smallJson, async (req, res) => {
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

// Protected Staff endpoints (works even when RLS blocks browser access to orders/waiters)
app.get('/api/staff/me', requireStaffAuth, (req, res) => res.json({ staff: req.staff }));

app.get('/api/staff/orders', requireStaffAuth, async (req, res) => {
  try {
    const { data } = await axios.get(`${SUPABASE_URL}/rest/v1/orders?select=*&order=id.desc&limit=100`, {
      headers: sbHeaders(),
      timeout: 10000,
    });
    res.json({ data: data || [] });
  } catch (error) {
    res.status(500).json({ error: 'Failed to load orders.' });
  }
});

app.post('/api/staff/heartbeat', requireStaffAuth, async (req, res) => {
  if (!req.staff?.id) return res.status(400).json({ error: 'Invalid staff session.' });
  try {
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

app.post('/api/staff/logout', requireStaffAuth, async (req, res) => {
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

app.post('/api/staff/login', loginLimiter, smallJson, async (req, res) => {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) return res.status(503).json({ error: 'Server-side auth is not configured yet.' });
  const cleanName = String(req.body?.username || '').trim().slice(0, 60);
  const cleanPin = String(req.body?.pin || '').trim().slice(0, 60);
  if (!cleanName || !cleanPin) return res.status(400).json({ error: 'Please enter both staff name and Login PIN.' });

  const lockKey = `staff:${cleanName.toLowerCase()}`;
  const state = checkLockout(lockKey);
  if (state.locked) return res.status(429).json({ error: state.message });

  try {
    const { data: rows } = await axios.get(
      `${SUPABASE_URL}/rest/v1/waiters?name=ilike.${encodeURIComponent(cleanName)}&select=id,name,badge,role,pin,is_blocked,is_online,last_seen&limit=1`,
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
    loginLockouts.delete(lockKey);
    const role = String(staff.role || 'waiter').toLowerCase();
    await axios.patch(
      `${SUPABASE_URL}/rest/v1/waiters?id=eq.${encodeURIComponent(staff.id)}`,
      { is_online: true, last_seen: new Date().toISOString() },
      { headers: sbHeaders(), timeout: 10000 }
    );
    const sessionToken = signSessionToken({ id: staff.id, name: staff.name, role });
    pushAuditLog({ event: 'STAFF_LOGIN_OK', name: staff.name, role, timestamp: new Date().toISOString() });
    res.json({ id: staff.id, name: staff.name, badge: staff.badge || 'Staff Badge', role, sessionToken });
  } catch (error) {
    console.error('Staff Login Error:', error.response?.data || error.message);
    res.status(500).json({ error: 'Connection error verifying credentials.' });
  }
});

app.post('/api/stk-push', stkLimiter, smallJson, getAccessToken, async (req, res) => {
  try {
    const idempKey = req.headers['x-idempotency-key'] || req.body?.idempotencyKey;
    const dup = checkIdempotency(idempKey);
    if (dup.duplicate) return res.json(dup.previous);

    const formattedPhone = formatPhoneNumber(req.body?.phone);
    if (!isValidKenyanMpesaPhone(formattedPhone)) return res.status(400).json({ error: 'Invalid M-Pesa phone number.' });

    const verifiedAmount = await resolveVerifiedAmount(req.body);
    if (!Number.isFinite(verifiedAmount) || verifiedAmount < 1 || verifiedAmount > 150000) {
      return res.status(400).json({ error: 'Verified amount must be between KES 1 and KES 150,000.' });
    }

    const timestamp = getTimestamp();
    const password = Buffer.from(SHORTCODE + PASSKEY + timestamp).toString('base64');
    const safeRef = String(req.body?.table || 'RapidLoungeVoi').replace(/[^a-zA-Z0-9 -]/g, '').slice(0, 20);
    const response = await axios.post(
      `${MPESA_BASE_URL}/mpesa/stkpush/v1/processrequest`,
      {
        BusinessShortCode: SHORTCODE, Password: password, Timestamp: timestamp,
        TransactionType: 'CustomerBuyGoodsOnline', Amount: verifiedAmount,
        PartyA: formattedPhone, PartyB: TILL_NUMBER, PhoneNumber: formattedPhone,
        CallBackURL: CALLBACK_URL, AccountReference: safeRef || 'RapidLoungeVoi', TransactionDesc: 'Lounge Order',
      },
      { headers: { Authorization: `Bearer ${req.accessToken}` }, timeout: 15000 }
    );
    const cid = response.data.CheckoutRequestID;
    if (cid) {
      setCallbackResult(cid, {
        status: 'pending',
        expectedAmount: verifiedAmount,
        resultCode: null,
        resultDesc: 'Awaiting M-Pesa PIN',
        receiptNumber: null,
        updatedAt: new Date().toISOString(),
      });
    }
    saveIdempotency(idempKey, response.data);
    pushAuditLog({
      event: 'STK_DISPATCH',
      phone: maskPhone(formattedPhone),
      amount: verifiedAmount,
      serverVerified: true,
      checkoutRequestId: cid,
      timestamp: new Date().toISOString(),
    });
    res.json(response.data);
  } catch (error) {
    const errData = error.response?.data;
    if (errData?.errorCode === '500.001.1001' || String(errData?.errorMessage || '').toLowerCase().includes('still under processing')) {
      return res.status(409).json({ error: 'A payment prompt is already pending on that phone. Wait 30 seconds and retry.' });
    }
    res.status(400).json({ error: errData?.errorMessage || error.message || 'Failed to initiate STK Push' });
  }
});

app.post('/api/stk-query', queryLimiter, smallJson, getAccessToken, async (req, res) => {
  try {
    const checkoutRequestId = String(req.body?.checkoutRequestId || '').trim();
    if (!checkoutRequestId || checkoutRequestId.length > 80) return res.status(400).json({ error: 'Valid checkoutRequestId is required.' });
    const cached = callbackResults.get(checkoutRequestId);
    if (cached && cached.status !== 'pending') {
      return res.json({ ResultCode: String(cached.resultCode), ResultDesc: cached.resultDesc, MpesaReceiptNumber: cached.receiptNumber, source: 'callback' });
    }
    const timestamp = getTimestamp();
    const password = Buffer.from(SHORTCODE + PASSKEY + timestamp).toString('base64');
    const response = await axios.post(
      `${MPESA_BASE_URL}/mpesa/stkpushquery/v1/query`,
      { BusinessShortCode: SHORTCODE, Password: password, Timestamp: timestamp, CheckoutRequestID: checkoutRequestId },
      { headers: { Authorization: `Bearer ${req.accessToken}` }, timeout: 15000 }
    );
    const code = String(response.data.ResultCode);
    setCallbackResult(checkoutRequestId, {
      ...cached,
      status: code === '0' ? 'paid' : 'failed',
      resultCode: code,
      resultDesc: response.data.ResultDesc,
      receiptNumber: cached?.receiptNumber || null,
      updatedAt: new Date().toISOString(),
    });
    res.json(response.data);
  } catch (error) {
    if (error.response?.data?.errorCode === '500.001.1001') return res.json({ ResultCode: 'PENDING', ResultDesc: 'Processing on handset.' });
    res.status(500).json({ error: 'Failed to query STK status' });
  }
});

app.post('/api/callback', smallJson, (req, res) => {
  const cb = req.body?.Body?.stkCallback;
  const cid = cb?.CheckoutRequestID;
  if (cid && callbackResults.has(cid)) {
    const existing = callbackResults.get(cid);
    // Replay protection: ignore duplicate callbacks once already marked paid
    if (existing.status === 'paid') {
      return res.json({ ResultCode: 0, ResultDesc: 'Accepted' });
    }

    const resultCode = Number(cb.ResultCode);
    const items = Array.isArray(cb.CallbackMetadata?.Item) ? cb.CallbackMetadata.Item : [];
    const receiptNumber = resultCode === 0 ? items.find((i) => i.Name === 'MpesaReceiptNumber')?.Value || null : null;
    const paidAmount = resultCode === 0 ? Number(items.find((i) => i.Name === 'Amount')?.Value || 0) : 0;

    if (resultCode === 0 && Number.isFinite(existing.expectedAmount) && paidAmount < existing.expectedAmount) {
      setCallbackResult(cid, {
        ...existing,
        status: 'failed',
        resultCode: 'AMOUNT_MISMATCH',
        resultDesc: `Paid amount (KES ${paidAmount}) is less than expected (KES ${existing.expectedAmount}).`,
        receiptNumber,
        updatedAt: new Date().toISOString(),
      });
      pushAuditLog({
        event: 'STK_AMOUNT_MISMATCH',
        expectedAmount: existing.expectedAmount,
        paidAmount,
        receiptNumber,
        checkoutRequestId: cid,
        timestamp: new Date().toISOString(),
      });
      return res.json({ ResultCode: 0, ResultDesc: 'Accepted' });
    }

    setCallbackResult(cid, {
      ...existing,
      status: resultCode === 0 ? 'paid' : 'failed',
      resultCode: String(resultCode),
      resultDesc: String(cb.ResultDesc || ''),
      receiptNumber,
      paidAmount,
      updatedAt: new Date().toISOString(),
    });
    pushAuditLog({ event: 'STK_CALLBACK', resultCode, paidAmount, receiptNumber, checkoutRequestId: cid, timestamp: new Date().toISOString() });
  }
  res.json({ ResultCode: 0, ResultDesc: 'Accepted' });
});

app.get('/api/payment-status/:checkoutRequestId', queryLimiter, (req, res) => {
  const record = callbackResults.get(req.params.checkoutRequestId);
  if (!record) return res.status(404).json({ status: 'unknown', message: 'Transaction not found.' });
  res.json(record);
});

app.get('/api/audit-logs', requireAdminSession, (req, res) => res.json({ success: true, logs: auditLogs }));

app.post('/api/ai-chat', aiLimiter, aiJson, async (req, res) => {
  if (!GEMINI_API_KEY) return res.status(503).json({ error: 'AI Concierge is not configured yet.' });
  try {
    const { message = '', imageBase64 = '', imageMimeType = 'image/jpeg', history = [], language = 'EN' } = req.body || {};
    const cleanMsg = String(message).trim().slice(0, 1500);
    if (!cleanMsg && !imageBase64) return res.status(400).json({ error: 'Please send a message or attach an image.' });
    const langInstruction = language === 'SW' ? 'Kiswahili' : language === 'EN' ? 'English' : String(language).slice(0, 20);
    const systemInstruction = { parts: [{ text: `You are Rapid AI, the friendly concierge for Rapid Lounge Voi ("Sherehe Lazima!"), Kaloleni Main Road, Voi, Kenya. M-Pesa Till Number: 1815773. Reply concisely in ${langInstruction}, adapting if the guest uses another language.` }] };
    const contents = (Array.isArray(history) ? history.slice(-10) : []).map((h) => ({ role: h.role === 'assistant' ? 'model' : 'user', parts: [{ text: String(h.text || '').slice(0, 1000) }] }));
    const userParts = [];
    if (cleanMsg) userParts.push({ text: cleanMsg });
    if (imageBase64) userParts.push({ inlineData: { mimeType: imageMimeType || 'image/jpeg', data: imageBase64.includes(',') ? imageBase64.split(',')[1] : imageBase64 } });
    contents.push({ role: 'user', parts: userParts });
    const response = await axios.post(`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY}`, { systemInstruction, contents }, { timeout: 20000 });
    res.json({ reply: response.data?.candidates?.[0]?.content?.parts?.[0]?.text || 'Sorry, I could not generate a reply right now.' });
  } catch (error) {
    console.error('AI Chat Error:', error.response?.data || error.message);
    res.status(500).json({ error: 'AI Concierge is temporarily unavailable.' });
  }
});

app.use((err, req, res, _next) => {
  if (err?.message === 'Blocked by CORS policy') return res.status(403).json({ error: 'Origin not allowed.' });
  if (err?.type === 'entity.too.large') return res.status(413).json({ error: 'Request payload too large.' });
  res.status(500).json({ error: 'Internal server error.' });
});

const server = app.listen(PORT, () => console.log(`🚀 Rapid Lounge SECURED server (Shortcode ${SHORTCODE} → Till ${TILL_NUMBER}) on port ${PORT}`));
server.headersTimeout = 65_000;
server.requestTimeout = 60_000;
server.keepAliveTimeout = 30_000;