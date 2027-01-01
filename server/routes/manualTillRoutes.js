import express from 'express';
import axios from 'axios';
import {
  SUPABASE_URL,
  SUPABASE_SERVICE_ROLE_KEY,
  TILL_NUMBER,
  sbHeaders,
} from '../config.js';
import { orderLimiter, pushAuditLog } from '../store.js';
import { resolveVerifiedAmount } from '../middleware.js';

const router = express.Router();
const smallJson = express.json({ limit: '64kb' });

const ensureSupabase = (res) => {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    res.status(503).json({ error: 'Database credentials missing on server.' });
    return false;
  }
  return true;
};

async function fetchPromoDiscountPercent(rawCode) {
  const code = String(rawCode || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (!code) return { code: null, discountPercent: 0 };

  const { data } = await axios.get(
    `${SUPABASE_URL}/rest/v1/promo_codes?code=eq.${encodeURIComponent(code)}&active=eq.true&limit=1`,
    { headers: sbHeaders(), timeout: 8000 }
  );
  const row = Array.isArray(data) ? data[0] : null;
  if (!row) return { error: 'Promo code not found or inactive.' };
  if (row.expires_at && new Date(row.expires_at).getTime() < Date.now()) {
    return { error: 'This promo code has expired.' };
  }
  return { code: row.code, discountPercent: Number(row.discount_percent || 0) };
}

// 1. Validate Promo / Loyalty Code server-side
router.post('/api/promo/validate', orderLimiter, smallJson, async (req, res) => {
  if (!ensureSupabase(res)) return;
  const code = String(req.body?.code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (!code) return res.status(400).json({ error: 'Enter a promo code.' });

  try {
    const result = await fetchPromoDiscountPercent(code);
    if (result.error) return res.status(404).json({ error: result.error });
    res.json({
      ok: true,
      code: result.code,
      discountPercent: result.discountPercent,
    });
  } catch (error) {
    console.error('Promo Validate Error:', error.response?.data || error.message);
    res.status(500).json({ error: 'Could not validate promo code.' });
  }
});

// 2. Manual Till Receipt Fallback (blocks duplicate receipts + verifies real prices)
router.post('/api/orders/manual-till', orderLimiter, smallJson, async (req, res) => {
  if (!ensureSupabase(res)) return;
  const receiptCode = String(req.body?.receiptCode || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  const tableNumber = String(req.body?.tableNumber || 'Main Floor').trim().slice(0, 40);
  const customerName = String(req.body?.customerName || 'Guest').trim().slice(0, 60);
  const phone = String(req.body?.phone || '').trim().slice(0, 20);
  const tipAmount = Math.max(0, Math.min(50000, Math.round(Number(req.body?.tipAmount || 0))));

  if (receiptCode.length < 8 || receiptCode.length > 14) {
    return res.status(400).json({ error: 'Enter a valid M-Pesa SMS receipt code (e.g. UA82K19X0P).' });
  }

  let verifiedBaseTotal;
  let appliedPromo = { code: null, discountPercent: 0 };

  try {
    verifiedBaseTotal = await resolveVerifiedAmount({
      cartItems: req.body?.cartItems,
      unitBooking: req.body?.unitBooking,
    });

    if (req.body?.promoCode) {
      const promo = await fetchPromoDiscountPercent(req.body.promoCode);
      if (promo.error) return res.status(400).json({ error: promo.error });
      appliedPromo = promo;
    }
  } catch (err) {
    return res.status(400).json({ error: err.message || 'Could not verify order items on server.' });
  }

  const discountAmount = Math.round((verifiedBaseTotal * appliedPromo.discountPercent) / 100);
  const totalAmount = Math.max(1, verifiedBaseTotal - discountAmount) + tipAmount;
  const ticketCode = `RL-TILL-${Math.floor(100000 + Math.random() * 900000)}`;

  try {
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
    const promoNote = appliedPromo.code ? ` [${appliedPromo.code} -${appliedPromo.discountPercent}%]` : '';
    const tipNote = tipAmount > 0 ? ` + Tip KES ${tipAmount}` : '';
    await axios.post(
      `${SUPABASE_URL}/rest/v1/orders`,
      {
        ticket_code: ticketCode,
        customer_name: customerName,
        phone,
        unit_booked: tableNumber,
        total_amount: totalAmount,
        status: `MANUAL TILL ${TILL_NUMBER} [${receiptCode}]${promoNote}${tipNote} — Verify SMS & Amount`,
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
      promoCode: appliedPromo.code,
      timestamp: new Date().toISOString(),
    });
    res.json({ ok: true, ticketCode, receiptCode, total: totalAmount });
  } catch (error) {
    console.error('Manual Till Error:', error.response?.data || error.message);
    res.status(500).json({ error: 'Could not submit manual till receipt.' });
  }
});

export default router;