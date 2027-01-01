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

async function releaseClaimedReceipt(receiptCode) {
  if (!receiptCode || !SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) return;
  await axios
    .delete(
      `${SUPABASE_URL}/rest/v1/used_mpesa_receipts?receipt_code=eq.${encodeURIComponent(receiptCode)}`,
      { headers: sbHeaders(), timeout: 5000 }
    )
    .catch(() => {});
}

async function buildVerifiedItemsDescription(cartItems, fallbackText = '') {
  if (!Array.isArray(cartItems) || cartItems.length === 0) {
    return String(fallbackText || '').trim().replace(/[[\]]/g, '').slice(0, 300);
  }
  try {
    const { data } = await axios.get(
      `${SUPABASE_URL}/rest/v1/menu_items?select=id,name&limit=500`,
      { headers: sbHeaders(), timeout: 8000 }
    );
    const byId = new Map((Array.isArray(data) ? data : []).map((m) => [String(m.id), String(m.name || 'Item').trim()]));
    const parts = [];
    for (const item of cartItems) {
      const qty = Math.max(1, Math.min(100, Math.floor(Number(item?.qty || 1))));
      const realName = byId.get(String(item?.id));
      if (realName) parts.push(`${qty}x ${realName}`);
    }
    if (parts.length > 0) return parts.join(', ').slice(0, 300);
  } catch {
    // Fall back to sanitized text if catalog lookup temporarily fails
  }
  return String(fallbackText || '').trim().replace(/[[\]]/g, '').slice(0, 300);
}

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
    const verifiedDesc = await buildVerifiedItemsDescription(req.body?.cartItems, req.body?.itemsDescription);
    const unitBooked = verifiedDesc ? `${tableNumber} [${verifiedDesc}]` : tableNumber;
    const promoNote = appliedPromo.code ? ` [${appliedPromo.code} -${appliedPromo.discountPercent}%]` : '';
    const tipNote = tipAmount > 0 ? ` + Tip KES ${tipAmount}` : '';

    await axios.post(
      `${SUPABASE_URL}/rest/v1/orders`,
      {
        ticket_code: ticketCode,
        customer_name: customerName,
        phone,
        unit_booked: unitBooked,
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
    await releaseClaimedReceipt(receiptCode);
    console.error('Manual Till Error:', error.response?.data || error.message);
    res.status(500).json({ error: 'Could not submit manual till receipt.' });
  }
});

// 3. Event Ticket Booking (server-verified price, cap check, and duplicate SMS receipt lock)
router.post('/api/events/book-ticket', orderLimiter, smallJson, async (req, res) => {
  if (!ensureSupabase(res)) return;

  const eventId = Number(req.body?.eventId);
  const qty = Math.max(1, Math.min(10, Math.floor(Number(req.body?.qty || 1))));
  const customerName = String(req.body?.customerName || '').trim().slice(0, 80);
  const phone = String(req.body?.phone || '').trim().slice(0, 20);
  const receiptCode = String(req.body?.receiptCode || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');

  if (!Number.isFinite(eventId) || eventId <= 0) {
    return res.status(400).json({ error: 'Valid event ID is required.' });
  }
  if (!customerName || phone.replace(/\D/g, '').length < 9) {
    return res.status(400).json({ error: 'Please enter your full name and valid phone number.' });
  }

  let eventRow;
  try {
    const { data } = await axios.get(
      `${SUPABASE_URL}/rest/v1/events?id=eq.${encodeURIComponent(eventId)}&select=id,title,day,time,ticket_price,ticket_cap,tickets_sold&limit=1`,
      { headers: sbHeaders(), timeout: 8000 }
    );
    eventRow = Array.isArray(data) ? data[0] : null;
    if (!eventRow) return res.status(404).json({ error: 'Event not found.' });
  } catch (err) {
    console.error('Event Lookup Error:', err.response?.data || err.message);
    return res.status(500).json({ error: 'Could not verify event details right now.' });
  }

  const unitPrice = Math.max(0, Math.round(Number(eventRow.ticket_price || 0)));
  const cap = Math.max(0, Number(eventRow.ticket_cap || 0));
  const sold = Math.max(0, Number(eventRow.tickets_sold || 0));

  if (cap > 0 && sold + qty > cap) {
    const left = Math.max(0, cap - sold);
    return res.status(400).json({
      error: left === 0 ? 'Sorry, this event is sold out.' : `Only ${left} ticket${left > 1 ? 's' : ''} remaining.`,
    });
  }

  if (unitPrice > 0 && (receiptCode.length < 8 || receiptCode.length > 14)) {
    return res.status(400).json({
      error: `Pay via Till ${TILL_NUMBER} first, then enter your M-Pesa / Airtel SMS code (8–14 chars).`,
    });
  }

  const totalAmount = unitPrice * qty;
  const ticketCode = `RL-EVT-${Math.floor(100000 + Math.random() * 900000)}`;
  const todayStr = new Date().toISOString().slice(0, 10);
  const rawDay = String(eventRow.day || '').trim();
  const eventDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDay) ? rawDay : todayStr;
  const eventTime = String(eventRow.time || '9:00 PM').slice(0, 20);

  if (unitPrice > 0) {
    try {
      await axios.post(
        `${SUPABASE_URL}/rest/v1/used_mpesa_receipts`,
        {
          receipt_code: receiptCode,
          ticket_code: ticketCode,
          expected_amount: totalAmount,
          source: 'event_ticket',
          status: 'pending_verification',
        },
        { headers: sbHeaders(), timeout: 8000 }
      );
    } catch (err) {
      if (err.response?.status === 409 || err.response?.data?.code === '23505') {
        pushAuditLog({
          event: 'DUPLICATE_EVENT_RECEIPT_BLOCKED',
          eventId,
          receiptCode,
          ip: req.ip,
          timestamp: new Date().toISOString(),
        });
        return res.status(409).json({
          error: `Receipt code ${receiptCode} has ALREADY been used. Each receipt can only be redeemed once.`,
        });
      }
      console.error('Event Receipt Lock Error:', err.response?.data || err.message);
      return res.status(500).json({ error: 'Could not verify receipt uniqueness right now.' });
    }
  }

  try {
    await axios.post(
      `${SUPABASE_URL}/rest/v1/reservations`,
      {
        customer_name: customerName,
        phone,
        date: eventDate,
        time: eventTime,
        guests: `${qty} Event Ticket${qty > 1 ? 's' : ''}`,
        unit_booked: `EVENT: ${String(eventRow.title || 'Event').slice(0, 120)}`,
        total_amount: totalAmount,
        ticket_code: ticketCode,
        payment_status:
          unitPrice > 0
            ? `Manual Till ${TILL_NUMBER} [${receiptCode}] — Verify SMS & Amount`
            : 'Free Entry RSVP',
        status: unitPrice > 0 ? 'Pending SMS Check' : 'Confirmed',
      },
      { headers: sbHeaders(), timeout: 10000 }
    );

    if (cap > 0) {
      await axios
        .patch(
          `${SUPABASE_URL}/rest/v1/events?id=eq.${encodeURIComponent(eventId)}`,
          { tickets_sold: sold + qty },
          { headers: sbHeaders(), timeout: 6000 }
        )
        .catch(() => {});
    }

    pushAuditLog({
      event: 'EVENT_TICKET_BOOKED',
      eventId,
      eventTitle: eventRow.title,
      ticketCode,
      qty,
      totalAmount,
      receiptCode: unitPrice > 0 ? receiptCode : null,
      timestamp: new Date().toISOString(),
    });

    res.json({ ok: true, ticketCode, totalAmount });
  } catch (error) {
    if (unitPrice > 0) await releaseClaimedReceipt(receiptCode);
    console.error('Event Ticket Booking Error:', error.response?.data || error.message);
    res.status(500).json({ error: 'Could not save event ticket. Please try again.' });
  }
});

export default router;