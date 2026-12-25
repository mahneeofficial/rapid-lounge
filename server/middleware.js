import axios from 'axios';
import { verifySecret, verifySessionToken, computeVerifiedTotal } from '../security.js';
import {
  ADMIN_API_KEY,
  SUPABASE_URL,
  SUPABASE_SERVICE_ROLE_KEY,
  CONSUMER_KEY,
  CONSUMER_SECRET,
  MPESA_BASE_URL,
  sbHeaders,
} from './config.js';

export function requireAdminKey(req, res, next) {
  if (!ADMIN_API_KEY) return res.status(503).json({ error: 'ADMIN_API_KEY is not configured.' });
  if (!verifySecret(String(req.headers['x-admin-key'] || ''), ADMIN_API_KEY)) {
    return res.status(401).json({ error: 'Unauthorized.' });
  }
  next();
}

export function requireAdminSession(req, res, next) {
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

export function requireStaffAuth(req, res, next) {
  const auth = String(req.headers.authorization || '');
  const payload = verifySessionToken(auth.startsWith('Bearer ') ? auth.slice(7).trim() : '');
  if (!payload) return res.status(401).json({ error: 'Session expired or invalid.' });
  req.staff = payload;
  next();
}

export async function getAccessToken(req, res, next) {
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

export async function resolveVerifiedAmount(body) {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error('Server price verification is unavailable (database credentials missing).');
  }
  if (Array.isArray(body?.cartItems) && body.cartItems.length > 0) {
    const { data: rows } = await axios.get(`${SUPABASE_URL}/rest/v1/menu_items?select=id,price,name`, {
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