import express from 'express';
import axios from 'axios';
import { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, TILL_NUMBER, sbHeaders } from '../config.js';
import { callbackResults, setCallbackResult, pushAuditLog, orderLimiter } from '../store.js';
import { resolveVerifiedAmount } from '../middleware.js';

const router = express.Router();
const smallJson = express.json({ limit: '100kb' });

router.post('/api/orders/cash', orderLimiter, smallJson, async (req, res) => {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    return res.status(503).json({ error: 'Database service unavailable.' });
  }
  const customerName = String(req.body?.customerName || '').trim().slice(0, 80);
  const phone = String(req.body?.phone || '').trim().slice(0, 20);
  const tableNumber = String(req.body?.tableNumber || '').trim().slice(0, 60);
  const itemsDescription = String(req.body?.itemsDescription || '').trim().slice(0, 400);
  const ticketCode = String(req.body?.ticketCode || `RL-BAR-${Math.floor(10000 + Math.random() * 90000)}`).slice(0, 30);

  if (!customerName || !phone || !tableNumber) {
    return res.status(400).json({ error: 'Customer name, phone, and table are required.' });
  }

  try {
    const verifiedTotal = await resolveVerifiedAmount({ cartItems: req.body?.cartItems });
    const { data } = await axios.post(
      `${SUPABASE_URL}/rest/v1/orders`,
      {
        customer_name: customerName,
        phone,
        unit_booked: `${tableNumber} [${itemsDescription}]`,
        total_amount: verifiedTotal,
        ticket_code: ticketCode,
        status: 'CASH ON DELIVERY - Awaiting Bartender',
        is_redeemed: false,
      },
      { headers: { ...sbHeaders(), Prefer: 'return=representation' }, timeout: 10000 }
    );
    pushAuditLog({ event: 'ORDER_CASH_CREATED', ticketCode, total: verifiedTotal, timestamp: new Date().toISOString() });
    res.json({ ok: true, ticketCode, total: verifiedTotal, data });
  } catch (error) {
    res.status(400).json({ error: error.response?.data?.message || error.message || 'Could not dispatch order.' });
  }
});

router.post('/api/orders/confirm', orderLimiter, smallJson, async (req, res) => {
  const checkoutRequestId = String(req.body?.checkoutRequestId || '').trim();
  const payment = callbackResults.get(checkoutRequestId);
  if (!payment || payment.status !== 'paid') {
    return res.status(402).json({ error: 'Payment has not been verified by M-Pesa.' });
  }
  if (payment.orderSaved) {
    return res.json({ ok: true, ticketCode: payment.ticketCode, duplicate: true });
  }

  const customerName = String(req.body?.customerName || '').trim().slice(0, 80);
  const phone = String(req.body?.phone || '').trim().slice(0, 20);
  const tableNumber = String(req.body?.tableNumber || '').trim().slice(0, 60);
  const itemsDescription = String(req.body?.itemsDescription || '').trim().slice(0, 400);
  const ticketCode = String(req.body?.ticketCode || `RL-BAR-${Math.floor(10000 + Math.random() * 90000)}`).slice(0, 30);
  const receipt = payment.receiptNumber ? `[${payment.receiptNumber}] ` : '';

  try {
    await axios.post(
      `${SUPABASE_URL}/rest/v1/orders`,
      {
        customer_name: customerName,
        phone,
        unit_booked: `${tableNumber} [${itemsDescription}]`,
        total_amount: payment.expectedAmount,
        ticket_code: ticketCode,
        status: `PAID (M-Pesa) ${receipt}Awaiting Bartender`,
        is_redeemed: false,
      },
      { headers: sbHeaders(), timeout: 10000 }
    );
    setCallbackResult(checkoutRequestId, { ...payment, orderSaved: true, ticketCode });
    pushAuditLog({ event: 'ORDER_MPESA_CONFIRMED', ticketCode, total: payment.expectedAmount, receiptNumber: payment.receiptNumber, timestamp: new Date().toISOString() });
    res.json({ ok: true, ticketCode, total: payment.expectedAmount });
  } catch (error) {
    res.status(500).json({ error: error.response?.data?.message || 'Could not save verified order.' });
  }
});

router.post('/api/reservations/confirm', orderLimiter, smallJson, async (req, res) => {
  const checkoutRequestId = String(req.body?.checkoutRequestId || '').trim();
  const payment = callbackResults.get(checkoutRequestId);
  if (!payment || payment.status !== 'paid') {
    return res.status(402).json({ error: 'Payment has not been verified by M-Pesa.' });
  }
  if (payment.orderSaved) {
    return res.json({ ok: true, ticketCode: payment.ticketCode, duplicate: true });
  }

  const ticketCode = `RL-VIP-${Math.floor(100000 + Math.random() * 900000)}`;
  const receipt = payment.receiptNumber ? `[${payment.receiptNumber}]` : '';
  const b = req.body || {};

  try {
    await axios.post(
      `${SUPABASE_URL}/rest/v1/reservations`,
      {
        customer_name: String(b.customerName || '').trim().slice(0, 80),
        phone: String(b.phone || '').trim().slice(0, 20),
        date: String(b.date || '').slice(0, 20),
        time: String(b.time || '21:00').slice(0, 10),
        guests: String(b.guests || '').slice(0, 60),
        unit_booked: String(b.unitBooked || '').slice(0, 200),
        total_amount: payment.expectedAmount,
        ticket_code: ticketCode,
        payment_status: `Verified KES ${payment.expectedAmount} ${receipt} via Till ${TILL_NUMBER}`,
        status: 'Confirmed',
        checkout_request_id: checkoutRequestId,
      },
      { headers: sbHeaders(), timeout: 10000 }
    );
    setCallbackResult(checkoutRequestId, { ...payment, orderSaved: true, ticketCode });
    pushAuditLog({ event: 'RESERVATION_CONFIRMED', ticketCode, total: payment.expectedAmount, receiptNumber: payment.receiptNumber, timestamp: new Date().toISOString() });
    res.json({ ok: true, ticketCode });
  } catch (error) {
    res.status(500).json({ error: error.response?.data?.message || 'Could not save verified reservation.' });
  }
});

export default router;