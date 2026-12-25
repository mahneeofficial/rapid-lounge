import express from 'express';
import axios from 'axios';
import {
  SUPABASE_URL,
  SUPABASE_SERVICE_ROLE_KEY,
  TILL_NUMBER,
  sbHeaders,
} from '../config.js';
import { orderLimiter, pushAuditLog } from '../store.js';

const router = express.Router();
const smallJson = express.json({ limit: '64kb' });

const ensureSupabase = (res) => {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    res.status(503).json({ error: 'Database credentials missing on server.' });
    return false;
  }
  return true;
};

// 1. Validate Promo / Loyalty Code server-side
router.post('/api/promo/validate', orderLimiter, smallJson, async (req, res) => {
  if (!ensureSupabase(res)) return;
  const code = String(req.body?.code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (!code) return res.status(400).json({ error: 'Enter a promo code.' });

  try {
    const { data } = await axios.get(
      `${SUPABASE_URL}/rest/v1/promo_codes?code=eq.${encodeURIComponent(code)}&active=eq.true&limit=1`,
      { headers: sbHeaders(), timeout: 8000 }
    );
    const row = Array.isArray(data) ? data[0] : null;
    if (!row) return res.status(404).json({ error: 'Promo code not found or inactive.' });
    if (row.expires_at && new Date(row.expires_at).getTime() < Date.now()) {
      return res.status(400).json({ error: 'This promo code has expired.' });
    }
    res.json({
      ok: true,
      code: row.code,
      discountPercent: Number(row.discount_percent),
    });
  } catch (error) {
    console.error('Promo Validate Error:', error.response?.data || error.message);
    res.status(500).json({ error: 'Could not validate promo code.' });
  }
});

// 2. Manual Till 1815773 Receipt Fallback (blocks ANY duplicate receipt code forever)
router.post('/api/orders/manual-till', orderLimiter, smallJson, async (req, res) => {
  if (!ensureSupabase(res)) return;
  const receiptCode = String(req.body?.receiptCode || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  const tableNumber = String(req.body?.tableNumber || 'Main Floor').trim().slice(0, 40);
  const customerName = String(req.body?.customerName || 'Guest').trim().slice(0, 60);
  const phone = String(req.body?.phone || '').trim().slice(0, 20);
  const totalAmount = Math.max(0, Math.round(Number(req.body?.totalAmount || 0)));
  const tipAmount = Math.max(0, Math.round(Number(req.body?.tipAmount || 0)));

  if (receiptCode.length < 8 || receiptCode.length > 14) {
    return res.status(400).json({ error: 'Enter a valid M-Pesa SMS receipt code (e.g. UA82K19X0P).' });
  }
  if (totalAmount < 1) {
    return res.status(400).json({ error: 'Order total must be at least KES 1.' });
  }

  const ticketCode = `RL-TILL-${Math.floor(100000 + Math.random() * 900000)}`;

  try {
    // Atomic claim: UNIQUE constraint on receipt_code rejects duplicates permanently
    await axios.post(
      `${SUPABASE_URL}/rest/v1/used_mpesa_receipts`,
      {
        receipt_code: receiptCode,
        ticket_code: ticketCode,
        expected_amount: totalAmount,
        source: 'manual_till',
        status: 'pending_verification',
      },
      { headers: sbHeaders(), timeout: 8000 }
    );
  } catch (err) {
    const status = err.response?.status;
    const pgCode = err.response?.data?.code;
    if (status === 409 || pgCode === '23505') {
      pushAuditLog({
        event: 'DUPLICATE_RECEIPT_BLOCKED',
        receiptCode,
        tableNumber,
        ip: req.ip,
        timestamp: new Date().toISOString(),
      });
      return res.status(409).json({
        error: `Receipt code ${receiptCode} has ALREADY been used. Each receipt can only be redeemed once.`,
      });
    }
    console.error('Receipt Claim Error:', err.response?.data || err.message);
    return res.status(500).json({ error: 'Could not verify receipt uniqueness right now.' });
  }

  try {
    await axios.post(
      `${SUPABASE_URL}/rest/v1/orders`,
      {
        ticket_code: ticketCode,
        customer_name: customerName,
        phone,
        unit_booked: tableNumber,
        total_amount: totalAmount,
        status: `MANUAL TILL ${TILL_NUMBER} [${receiptCode}]${tipAmount > 0 ? ` + Tip KES ${tipAmount}` : ''} — Verify SMS & Amount`,
        is_redeemed: false,
      },
      { headers: sbHeaders(), timeout: 10000 }
    );
    pushAuditLog({
      event: 'MANUAL_TILL_ORDER',
      ticketCode,
      receiptCode,
      totalAmount,
      tipAmount,
      timestamp: new Date().toISOString(),
    });
    res.json({ ok: true, ticketCode, receiptCode, total: totalAmount });
  } catch (error) {
    console.error('Manual Till Error:', error.response?.data || error.message);
    res.status(500).json({ error: 'Could not submit manual till receipt.' });
  }
});

// 3. Open Table Tab — Get or create/add items to a running table tab
router.get('/api/tabs/:tableCode', orderLimiter, async (req, res) => {
  if (!ensureSupabase(res)) return;
  const tableCode = String(req.params.tableCode || '').trim().toUpperCase().slice(0, 24);
  if (!tableCode) return res.status(400).json({ error: 'Table code is required.' });

  try {
    const { data } = await axios.get(
      `${SUPABASE_URL}/rest/v1/table_tabs?table_code=eq.${encodeURIComponent(tableCode)}&status=eq.open&limit=1`,
      { headers: sbHeaders(), timeout: 8000 }
    );
    const tab = Array.isArray(data) ? data[0] : null;
    if (!tab) return res.status(404).json({ error: 'No open tab found for that table.' });
    res.json({ ok: true, tab });
  } catch (error) {
    console.error('Tab Lookup Error:', error.response?.data || error.message);
    res.status(500).json({ error: 'Could not load table tab.' });
  }
});

router.post('/api/tabs/add', orderLimiter, smallJson, async (req, res) => {
  if (!ensureSupabase(res)) return;
  const tableCode = String(req.body?.tableCode || '').trim().toUpperCase().slice(0, 24);
  const customerName = String(req.body?.customerName || 'Guest').trim().slice(0, 60);
  const phone = String(req.body?.phone || '').trim().slice(0, 20);
  const newItems = Array.isArray(req.body?.items) ? req.body.items : [];

  if (!tableCode || newItems.length === 0) {
    return res.status(400).json({ error: 'Table code and at least one item are required.' });
  }

  const sanitizedItems = newItems.map((item) => ({
    name: String(item.name || 'Item').slice(0, 80),
    qty: Math.max(1, Math.min(50, Math.round(Number(item.qty || 1)))),
    price: Math.max(0, Math.round(Number(item.price || 0))),
  }));
  const addedTotal = sanitizedItems.reduce((sum, i) => sum + i.qty * i.price, 0);

  try {
    const { data: existingRows } = await axios.get(
      `${SUPABASE_URL}/rest/v1/table_tabs?table_code=eq.${encodeURIComponent(tableCode)}&status=eq.open&limit=1`,
      { headers: sbHeaders(), timeout: 8000 }
    );
    const existing = Array.isArray(existingRows) ? existingRows[0] : null;

    if (existing) {
      const mergedItems = [...(Array.isArray(existing.items) ? existing.items : []), ...sanitizedItems];
      const nextSubtotal = Number(existing.subtotal || 0) + addedTotal;
      const { data: updated } = await axios.patch(
        `${SUPABASE_URL}/rest/v1/table_tabs?id=eq.${existing.id}`,
        {
          items: mergedItems,
          subtotal: nextSubtotal,
          updated_at: new Date().toISOString(),
        },
        { headers: { ...sbHeaders(), Prefer: 'return=representation' }, timeout: 8000 }
      );
      return res.json({ ok: true, tab: Array.isArray(updated) ? updated[0] : existing });
    }

    const { data: created } = await axios.post(
      `${SUPABASE_URL}/rest/v1/table_tabs`,
      {
        table_code: tableCode,
        customer_name: customerName,
        phone,
        items: sanitizedItems,
        subtotal: addedTotal,
        status: 'open',
      },
      { headers: { ...sbHeaders(), Prefer: 'return=representation' }, timeout: 8000 }
    );
    res.json({ ok: true, tab: Array.isArray(created) ? created[0] : null });
  } catch (error) {
    console.error('Tab Add Error:', error.response?.data || error.message);
    res.status(500).json({ error: 'Could not update table tab.' });
  }
});

export default router;