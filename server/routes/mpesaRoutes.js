import express from 'express';
import axios from 'axios';
import { checkIdempotency, saveIdempotency } from '../../security.js';
import {
  SHORTCODE,
  PASSKEY,
  TILL_NUMBER,
  CALLBACK_URL,
  MPESA_BASE_URL,
  formatPhoneNumber,
  isValidKenyanMpesaPhone,
  getTimestamp,
  maskPhone,
} from '../config.js';
import { callbackResults, setCallbackResult, pushAuditLog, stkLimiter, queryLimiter } from '../store.js';
import { getAccessToken, resolveVerifiedAmount } from '../middleware.js';

const router = express.Router();
const smallJson = express.json({ limit: '100kb' });

router.post('/api/stk-push', stkLimiter, smallJson, getAccessToken, async (req, res) => {
  try {
    const idempKey = req.headers['x-idempotency-key'] || req.body?.idempotencyKey;
    const dup = checkIdempotency(idempKey);
    if (dup.duplicate) return res.json(dup.previous);

    const formattedPhone = formatPhoneNumber(req.body?.phone);
    if (!isValidKenyanMpesaPhone(formattedPhone)) {
      return res.status(400).json({ error: 'Invalid M-Pesa phone number.' });
    }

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
        BusinessShortCode: SHORTCODE,
        Password: password,
        Timestamp: timestamp,
        TransactionType: 'CustomerBuyGoodsOnline',
        Amount: verifiedAmount,
        PartyA: formattedPhone,
        PartyB: TILL_NUMBER,
        PhoneNumber: formattedPhone,
        CallBackURL: CALLBACK_URL,
        AccountReference: safeRef || 'RapidLoungeVoi',
        TransactionDesc: 'Lounge Order',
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
        orderSaved: false,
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

router.post('/api/stk-query', queryLimiter, smallJson, getAccessToken, async (req, res) => {
  try {
    const checkoutRequestId = String(req.body?.checkoutRequestId || '').trim();
    if (!checkoutRequestId || checkoutRequestId.length > 80) {
      return res.status(400).json({ error: 'Valid checkoutRequestId is required.' });
    }
    const cached = callbackResults.get(checkoutRequestId);
    if (cached && cached.status !== 'pending') {
      return res.json({
        ResultCode: String(cached.resultCode),
        ResultDesc: cached.resultDesc,
        MpesaReceiptNumber: cached.receiptNumber,
        source: 'callback',
      });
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
    if (error.response?.data?.errorCode === '500.001.1001') {
      return res.json({ ResultCode: 'PENDING', ResultDesc: 'Processing on handset.' });
    }
    res.status(500).json({ error: 'Failed to query STK status' });
  }
});

router.post('/api/callback', smallJson, (req, res) => {
  const cb = req.body?.Body?.stkCallback;
  const cid = cb?.CheckoutRequestID;
  if (cid && callbackResults.has(cid)) {
    const existing = callbackResults.get(cid);
    if (existing.status === 'paid') return res.json({ ResultCode: 0, ResultDesc: 'Accepted' });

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
      pushAuditLog({ event: 'STK_AMOUNT_MISMATCH', expectedAmount: existing.expectedAmount, paidAmount, receiptNumber, checkoutRequestId: cid, timestamp: new Date().toISOString() });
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

router.get('/api/payment-status/:checkoutRequestId', queryLimiter, (req, res) => {
  const record = callbackResults.get(req.params.checkoutRequestId);
  if (!record) return res.status(404).json({ status: 'unknown', message: 'Transaction not found.' });
  res.json(record);
});

export default router;