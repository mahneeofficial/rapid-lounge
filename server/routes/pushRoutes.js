import express from 'express';
import webpush from 'web-push';

const router = express.Router();
router.use(express.json({ limit: '64kb' }));

const VAPID_PUBLIC_KEY = process.env.VAPID_PUBLIC_KEY || '';
const VAPID_PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY || '';
const VAPID_SUBJECT = process.env.VAPID_SUBJECT || 'mailto:manager@rapidlounge.co.ke';
const ADMIN_KEY = process.env.ADMIN_API_KEY || process.env.VITE_ADMIN_KEY || '';

const pushConfigured = Boolean(VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY);
if (pushConfigured) {
  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
}

// In-memory store keyed by subscription endpoint (swap/sync with Supabase push_subscriptions table later)
const subscriptions = new Map();

router.get('/api/push/public-key', (req, res) => {
  res.json({
    configured: pushConfigured,
    publicKey: pushConfigured ? VAPID_PUBLIC_KEY : null,
  });
});

router.post('/api/push/subscribe', (req, res) => {
  const { subscription, phone, tableCode } = req.body || {};
  if (!subscription || !subscription.endpoint || !subscription.keys) {
    return res.status(400).json({ error: 'Invalid push subscription object.' });
  }

  subscriptions.set(subscription.endpoint, {
    subscription,
    phone: phone ? String(phone).trim() : null,
    tableCode: tableCode ? String(tableCode).trim().toUpperCase() : null,
    updatedAt: new Date().toISOString(),
  });

  res.json({ ok: true, totalSubscribers: subscriptions.size });
});

router.post('/api/push/unsubscribe', (req, res) => {
  const { endpoint } = req.body || {};
  if (!endpoint) return res.status(400).json({ error: 'Endpoint is required.' });
  subscriptions.delete(endpoint);
  res.json({ ok: true });
});

router.post('/api/push/send', async (req, res) => {
  if (!pushConfigured) {
    return res.status(503).json({
      error: 'Web Push VAPID keys are not configured on the server yet.',
    });
  }

  if (ADMIN_KEY && req.headers['x-admin-key'] !== ADMIN_KEY) {
    return res.status(401).json({ error: 'Unauthorized push broadcast.' });
  }

  const { title, body, url = '/', tag = 'rapid-lounge-general', targetPhone, targetTable } = req.body || {};
  if (!title || !body) {
    return res.status(400).json({ error: 'title and body are required.' });
  }

  const payload = JSON.stringify({
    title: String(title),
    body: String(body),
    url: String(url),
    tag: String(tag),
  });

  let sent = 0;
  let removed = 0;

  for (const [endpoint, entry] of subscriptions.entries()) {
    if (targetPhone && entry.phone !== String(targetPhone).trim()) continue;
    if (targetTable && entry.tableCode !== String(targetTable).trim().toUpperCase()) continue;

    try {
      await webpush.sendNotification(entry.subscription, payload);
      sent += 1;
    } catch (err) {
      if (err?.statusCode === 404 || err?.statusCode === 410) {
        subscriptions.delete(endpoint);
        removed += 1;
      }
    }
  }

  res.json({ ok: true, sent, removed, remaining: subscriptions.size });
});

export default router;