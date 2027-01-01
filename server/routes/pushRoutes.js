import express from 'express';
import axios from 'axios';
import * as webpush from 'web-push';
import { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, sbHeaders } from '../config.js';
import { requireAdminSession, requireStaffAuth } from '../middleware.js';

const router = express.Router();
router.use(express.json({ limit: '64kb' }));

const VAPID_PUBLIC_KEY = process.env.VAPID_PUBLIC_KEY || '';
const VAPID_PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY || '';
const VAPID_SUBJECT = process.env.VAPID_SUBJECT || 'https://rapid-lounge.vercel.app';

const pushConfigured = Boolean(VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY);
const hasSupabase = Boolean(SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY);

const VALID_ROLES = new Set([
  'customer',
  'admin',
  'waiter',
  'bartender',
  'chef',
  'cashier',
  'housekeeping',
]);

if (pushConfigured) {
  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
}

// Fallback in-memory store used only when Supabase env vars are missing
const memorySubscriptions = new Map();

function normalizeRole(role) {
  const clean = String(role || 'customer').trim().toLowerCase();
  return VALID_ROLES.has(clean) ? clean : 'customer';
}

async function saveSubscription({ subscription, phone, tableCode, role }) {
  const cleanPhone = phone ? String(phone).trim() : null;
  const cleanTable = tableCode ? String(tableCode).trim().toUpperCase() : null;
  const cleanRole = normalizeRole(role);
  const updatedAt = new Date().toISOString();

  memorySubscriptions.set(subscription.endpoint, {
    subscription,
    phone: cleanPhone,
    tableCode: cleanTable,
    role: cleanRole,
    updatedAt,
  });

  if (!hasSupabase) return memorySubscriptions.size;

  const fullRow = {
    endpoint: subscription.endpoint,
    subscription,
    phone: cleanPhone,
    table_code: cleanTable,
    role: cleanRole,
    updated_at: updatedAt,
  };

  try {
    await axios.post(`${SUPABASE_URL}/rest/v1/push_subscriptions`, fullRow, {
      headers: { ...sbHeaders(), Prefer: 'resolution=merge-duplicates' },
      timeout: 6000,
    });
  } catch (err) {
    // Graceful fallback if the `role` column hasn't been added in Supabase yet
    const msg = String(err.response?.data?.message || err.message || '').toLowerCase();
    if (msg.includes('role') || msg.includes('column')) {
      const { role: _omit, ...legacyRow } = fullRow;
      await axios.post(`${SUPABASE_URL}/rest/v1/push_subscriptions`, legacyRow, {
        headers: { ...sbHeaders(), Prefer: 'resolution=merge-duplicates' },
        timeout: 6000,
      });
    } else {
      throw err;
    }
  }

  const { data } = await axios.get(`${SUPABASE_URL}/rest/v1/push_subscriptions?select=endpoint`, {
    headers: sbHeaders(),
    timeout: 6000,
  });
  return Array.isArray(data) ? data.length : memorySubscriptions.size;
}

async function deleteSubscription(endpoint) {
  memorySubscriptions.delete(endpoint);
  if (!hasSupabase) return;

  await axios
    .delete(
      `${SUPABASE_URL}/rest/v1/push_subscriptions?endpoint=eq.${encodeURIComponent(endpoint)}`,
      { headers: sbHeaders(), timeout: 6000 }
    )
    .catch(() => {});
}

async function loadSubscriptions() {
  if (!hasSupabase) {
    return Array.from(memorySubscriptions.entries()).map(([endpoint, entry]) => ({
      endpoint,
      ...entry,
    }));
  }

  try {
    const { data } = await axios.get(
      `${SUPABASE_URL}/rest/v1/push_subscriptions?select=endpoint,subscription,phone,table_code,role,updated_at`,
      { headers: sbHeaders(), timeout: 8000 }
    );
    return (Array.isArray(data) ? data : []).map((row) => ({
      endpoint: row.endpoint,
      subscription: row.subscription,
      phone: row.phone,
      tableCode: row.table_code,
      role: row.role || 'customer',
      updatedAt: row.updated_at,
    }));
  } catch (err) {
    const msg = String(err.response?.data?.message || err.message || '').toLowerCase();
    if (msg.includes('role') || msg.includes('column')) {
      const { data } = await axios.get(
        `${SUPABASE_URL}/rest/v1/push_subscriptions?select=endpoint,subscription,phone,table_code,updated_at`,
        { headers: sbHeaders(), timeout: 8000 }
      );
      return (Array.isArray(data) ? data : []).map((row) => ({
        endpoint: row.endpoint,
        subscription: row.subscription,
        phone: row.phone,
        tableCode: row.table_code,
        role: memorySubscriptions.get(row.endpoint)?.role || 'customer',
        updatedAt: row.updated_at,
      }));
    }
    throw err;
  }
}

export async function sendPushNotifications({
  title,
  body,
  url = '/',
  tag = 'rapid-lounge-general',
  targetPhone,
  targetTable,
  targetRole,
}) {
  if (!pushConfigured) {
    return { ok: false, sent: 0, removed: 0, remaining: 0, reason: 'VAPID keys not configured' };
  }

  const payload = JSON.stringify({
    title: String(title),
    body: String(body),
    url: String(url),
    tag: String(tag),
  });

  const cleanPhone = targetPhone ? String(targetPhone).trim() : null;
  const cleanTable = targetTable ? String(targetTable).trim().toUpperCase() : null;
  const cleanRole = targetRole ? normalizeRole(targetRole) : null;

  const entries = await loadSubscriptions();
  let sent = 0;
  let removed = 0;

  for (const entry of entries) {
    if (cleanPhone && entry.phone !== cleanPhone) continue;
    if (cleanTable && entry.tableCode !== cleanTable) continue;
    if (cleanRole && normalizeRole(entry.role) !== cleanRole) continue;

    try {
      await webpush.sendNotification(entry.subscription, payload);
      sent += 1;
    } catch (err) {
      if (err?.statusCode === 404 || err?.statusCode === 410) {
        await deleteSubscription(entry.endpoint);
        removed += 1;
      }
    }
  }

  return {
    ok: true,
    sent,
    removed,
    remaining: Math.max(0, entries.length - removed),
  };
}

router.get('/api/push/public-key', (req, res) => {
  res.json({
    configured: pushConfigured,
    publicKey: pushConfigured ? VAPID_PUBLIC_KEY : null,
    storage: hasSupabase ? 'supabase' : 'memory',
  });
});

// Public endpoint: strictly restricted to customer role to prevent staff alert snooping
router.post('/api/push/subscribe', async (req, res) => {
  const { subscription, phone, tableCode } = req.body || {};
  if (!subscription || !subscription.endpoint || !subscription.keys) {
    return res.status(400).json({ error: 'Invalid push subscription object.' });
  }

  try {
    const totalSubscribers = await saveSubscription({
      subscription,
      phone,
      tableCode,
      role: 'customer',
    });
    res.json({ ok: true, totalSubscribers, role: 'customer' });
  } catch (err) {
    console.error('Push Subscribe Error:', err.response?.data || err.message);
    res.status(500).json({ error: 'Failed to save push subscription.' });
  }
});

// Authenticated staff endpoint: binds subscription strictly to the logged-in staff member's role
router.post('/api/push/subscribe-staff', requireStaffAuth, async (req, res) => {
  const { subscription, phone, tableCode } = req.body || {};
  if (!subscription || !subscription.endpoint || !subscription.keys) {
    return res.status(400).json({ error: 'Invalid push subscription object.' });
  }

  const verifiedRole = normalizeRole(req.staff?.role || 'waiter');
  try {
    const totalSubscribers = await saveSubscription({
      subscription,
      phone,
      tableCode,
      role: verifiedRole,
    });
    res.json({ ok: true, totalSubscribers, role: verifiedRole });
  } catch (err) {
    console.error('Staff Push Subscribe Error:', err.response?.data || err.message);
    res.status(500).json({ error: 'Failed to save staff push subscription.' });
  }
});

// Authenticated admin endpoint: binds subscription strictly to admin role
router.post('/api/push/subscribe-admin', requireAdminSession, async (req, res) => {
  const { subscription, phone, tableCode } = req.body || {};
  if (!subscription || !subscription.endpoint || !subscription.keys) {
    return res.status(400).json({ error: 'Invalid push subscription object.' });
  }

  try {
    const totalSubscribers = await saveSubscription({
      subscription,
      phone,
      tableCode,
      role: 'admin',
    });
    res.json({ ok: true, totalSubscribers, role: 'admin' });
  } catch (err) {
    console.error('Admin Push Subscribe Error:', err.response?.data || err.message);
    res.status(500).json({ error: 'Failed to save admin push subscription.' });
  }
});

router.post('/api/push/unsubscribe', async (req, res) => {
  const { endpoint } = req.body || {};
  if (!endpoint) return res.status(400).json({ error: 'Endpoint is required.' });

  await deleteSubscription(String(endpoint));
  res.json({ ok: true });
});

router.post('/api/push/send', requireAdminSession, async (req, res) => {
  if (!pushConfigured) {
    return res.status(503).json({
      error: 'Web Push VAPID keys are not configured on the server yet.',
    });
  }

  const { title, body, url = '/', tag = 'rapid-lounge-general', targetPhone, targetTable, targetRole } =
    req.body || {};
  if (!title || !body) {
    return res.status(400).json({ error: 'title and body are required.' });
  }

  try {
    const result = await sendPushNotifications({
      title,
      body,
      url,
      tag,
      targetPhone,
      targetTable,
      targetRole,
    });
    res.json(result);
  } catch (err) {
    console.error('Push Send Error:', err.response?.data || err.message);
    res.status(500).json({ error: 'Failed to send push notifications.' });
  }
});

export default router;