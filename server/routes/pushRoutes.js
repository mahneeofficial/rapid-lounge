import express from 'express';
import axios from 'axios';
import * as webpush from 'web-push';
import { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, sbHeaders } from '../config.js';
import { requireAdminSession } from '../middleware.js';

const router = express.Router();
router.use(express.json({ limit: '64kb' }));

const VAPID_PUBLIC_KEY = process.env.VAPID_PUBLIC_KEY || '';
const VAPID_PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY || '';
const VAPID_SUBJECT = process.env.VAPID_SUBJECT || 'https://rapid-lounge.vercel.app';

const pushConfigured = Boolean(VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY);
const hasSupabase = Boolean(SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY);

if (pushConfigured) {
  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
}

// Fallback in-memory store used only when Supabase env vars are missing
const memorySubscriptions = new Map();

async function saveSubscription({ subscription, phone, tableCode }) {
  const cleanPhone = phone ? String(phone).trim() : null;
  const cleanTable = tableCode ? String(tableCode).trim().toUpperCase() : null;
  const updatedAt = new Date().toISOString();

  memorySubscriptions.set(subscription.endpoint, {
    subscription,
    phone: cleanPhone,
    tableCode: cleanTable,
    updatedAt,
  });

  if (!hasSupabase) return memorySubscriptions.size;

  await axios.post(
    `${SUPABASE_URL}/rest/v1/push_subscriptions`,
    {
      endpoint: subscription.endpoint,
      subscription,
      phone: cleanPhone,
      table_code: cleanTable,
      updated_at: updatedAt,
    },
    {
      headers: { ...sbHeaders(), Prefer: 'resolution=merge-duplicates' },
      timeout: 6000,
    }
  );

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

  const { data } = await axios.get(
    `${SUPABASE_URL}/rest/v1/push_subscriptions?select=endpoint,subscription,phone,table_code,updated_at`,
    { headers: sbHeaders(), timeout: 8000 }
  );

  return (Array.isArray(data) ? data : []).map((row) => ({
    endpoint: row.endpoint,
    subscription: row.subscription,
    phone: row.phone,
    tableCode: row.table_code,
    updatedAt: row.updated_at,
  }));
}

router.get('/api/push/public-key', (req, res) => {
  res.json({
    configured: pushConfigured,
    publicKey: pushConfigured ? VAPID_PUBLIC_KEY : null,
    storage: hasSupabase ? 'supabase' : 'memory',
  });
});

router.post('/api/push/subscribe', async (req, res) => {
  const { subscription, phone, tableCode } = req.body || {};
  if (!subscription || !subscription.endpoint || !subscription.keys) {
    return res.status(400).json({ error: 'Invalid push subscription object.' });
  }

  try {
    const totalSubscribers = await saveSubscription({ subscription, phone, tableCode });
    res.json({ ok: true, totalSubscribers });
  } catch (err) {
    console.error('Push Subscribe Error:', err.response?.data || err.message);
    res.status(500).json({ error: 'Failed to save push subscription.' });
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

  const {
    title,
    body,
    url = '/',
    tag = 'rapid-lounge-general',
    targetPhone,
    targetTable,
  } = req.body || {};
  if (!title || !body) {
    return res.status(400).json({ error: 'title and body are required.' });
  }

  const payload = JSON.stringify({
    title: String(title),
    body: String(body),
    url: String(url),
    tag: String(tag),
  });

  try {
    const entries = await loadSubscriptions();
    let sent = 0;
    let removed = 0;

    for (const entry of entries) {
      if (targetPhone && entry.phone !== String(targetPhone).trim()) continue;
      if (targetTable && entry.tableCode !== String(targetTable).trim().toUpperCase()) continue;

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

    res.json({
      ok: true,
      sent,
      removed,
      remaining: Math.max(0, entries.length - removed),
    });
  } catch (err) {
    console.error('Push Send Error:', err.response?.data || err.message);
    res.status(500).json({ error: 'Failed to send push notifications.' });
  }
});

export default router;