import express from 'express';
import axios from 'axios';
import { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, sbHeaders } from '../config.js';
import { orderLimiter } from '../store.js';

const router = express.Router();
const smallJson = express.json({ limit: '32kb' });

// Public: Customer DJ Song Request / Shoutout (rate-limited)
router.post('/api/dj/request', orderLimiter, smallJson, async (req, res) => {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    return res.status(503).json({ error: 'Database credentials missing on server.' });
  }

  const customerName = String(req.body?.customerName || '').trim().slice(0, 60);
  const tableName = String(req.body?.tableName || '').trim().slice(0, 40);
  const songOrShoutout = String(req.body?.songOrShoutout || '').trim().slice(0, 140);
  const tipAmount = Math.max(0, Math.min(50000, Math.round(Number(req.body?.tipAmount || 0))));

  if (!customerName || !songOrShoutout) {
    return res.status(400).json({ error: 'Please enter your name and song or shoutout.' });
  }

  try {
    const { data } = await axios.post(
      `${SUPABASE_URL}/rest/v1/dj_requests`,
      {
        customer_name: customerName,
        table_name: tableName,
        song_or_shoutout: songOrShoutout,
        tip_amount: tipAmount,
        status: 'Queued',
      },
      { headers: { ...sbHeaders(), Prefer: 'return=representation' }, timeout: 8000 }
    );
    res.json({ ok: true, request: Array.isArray(data) ? data[0] : null });
  } catch (error) {
    console.error('DJ Request Error:', error.response?.data || error.message);
    res.status(500).json({ error: 'Could not submit song request right now.' });
  }
});

export default router;