import express from 'express';
import axios from 'axios';
import { checkIdempotency, saveIdempotency, verifySecret } from '../../security.js';
import {
  SHORTCODE,
  PASSKEY,
  TILL_NUMBER,
  CALLBACK_URL,
  MPESA_CALLBACK_SECRET,
  MPESA_BASE_URL,
  SUPABASE_URL,
  SUPABASE_SERVICE_ROLE_KEY,
  sbHeaders,
  formatPhoneNumber,
  isValidKenyanMpesaPhone,
  getTimestamp,
  maskPhone,
} from '../config.js';
import { callbackResults, setCallbackResult, pushAuditLog, stkLimiter, queryLimiter } from '../store.js';
import { getAccessToken, resolveVerifiedAmount, requireAdminSession } from '../middleware.js';

const router = express.Router();
const smallJson = express.json({ limit: '100kb' });

const ALLOWED_CALLBACK_IPS = (process.env.MPESA_ALLOWED_IPS || '')
  .split(',')
  .map((ip) => ip.trim())
  .filter(Boolean);

const isStillProcessing = (code, desc) => {
  const c = String(code ?? '').trim().toUpperCase();
  const d = String(desc ?? '').toLowerCase();
  return (
    c === 'PENDING' ||
    c === '' ||
    c === '500.001.1001' ||
    d.includes('still under processing') ||
    d.includes('under processing') ||
    d.includes('processing on handset')
  );
};

async function claimVerifiedStkReceipt(receiptNumber, checkoutRequestId, paidAmount) {
  if (!receiptNumber || !SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) return;
  const cleanCode = String(receiptNumber).trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!cleanCode) return;

  try {
    await axios.post(
      `${SUPABASE_URL}/rest/v1/used_mpesa_receipts`,
      {
        receipt_code: cleanCode,
        ticket_code: `STK-${String(checkoutRequestId).slice(-10)}`,
        expected_amount: Math.round(Number(paidAmount || 0)),
        source: 'stk_push',
        status: 'verified',
        verified_by: 'mpesa_callback',
        verified_at: new Date().toISOString(),
      },
      { headers: sbHeaders(), timeout: 5000 }
    );
  } catch (err) {
    // 409 / 23505 means it is already safely locked in used_mpesa_receipts
    if (err.response?.status !== 409 && err.response?.data?.code !== '23505') {
      console.error('STK Receipt Lock Error:', err.response?.data || err.message);
    }
  }
}

async function persistTransaction(cid, record) {
  setCallbackResult(cid, record);
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) return;
  await axios
    .post(
      `${SUPABASE_URL}/rest/v1/mpesa_transactions`,
      {
        checkout_request_id: cid,
        status: record.status || 'pending',
        expected_amount: Math.round(Number(record.expectedAmount || 0)),
        paid_amount: Math.round(Number(record.paidAmount || 0)),
        result_code: record.resultCode ?? null,
        result_desc: record.resultDesc ?? null,
        receipt_number: record.receiptNumber ?? null,
        order_saved: Boolean(record.orderSaved),
        ticket_code: record.ticketCode ?? null,
        updated_at: new Date().toISOString(),
      },
      { headers: { ...sbHeaders(), Prefer: 'resolution=merge-duplicates' }, timeout: 5000 }
    )
    .catch(() => {});
}

async function loadTransaction(cid) {
  if (callbackResults.has(cid)) return callbackResults.get(cid);
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) return null;
  try {
    const { data } = await axios.get(
      `${SUPABASE_URL}/rest/v1/mpesa_transactions?checkout_request_id=eq.${encodeURIComponent(cid)}&limit=1`,
      { headers: sbHeaders(), timeout: 5000 }
    );
    const row = Array.isArray(data) ? data[0] : null;
    if (!row) return null;
    const mapped = {
      status: row.status,
      expectedAmount: Number(row.expected_amount || 0),
      paidAmount: Number(row.paid_amount || 0),
      resultCode: row.result_code,
      resultDesc: row.result_desc,
      receiptNumber: row.receipt_number,
      orderSaved: Boolean(row.order_saved),
      ticketCode: row.ticket_code,
      updatedAt: row.updated_at,
    };
    setCallbackResult(cid, mapped);
    return mapped;
  } catch {
    return null;
  }
}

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
      await persistTransaction(cid, {
        status: 'pending',
        expectedAmount: verifiedAmount,
        paidAmount: 0,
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
    if (isStillProcessing(errData?.errorCode, errData?.errorMessage)) {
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
    const cached = await loadTransaction(checkoutRequestId);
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
    const code = String(response.data?.ResultCode ?? '').trim();
    const desc = String(response.data?.ResultDesc ?? '');

    if (isStillProcessing(code, desc)) {
      return res.json({ ResultCode: 'PENDING', ResultDesc: 'Processing on handset.' });
    }

    await persistTransaction(checkoutRequestId, {
      ...cached,
      expectedAmount: cached?.expectedAmount || 0,
      status: code === '0' ? 'paid' : 'failed',
      resultCode: code,
      resultDesc: desc,
      receiptNumber: cached?.receiptNumber || null,
      updatedAt: new Date().toISOString(),
    });
    if (code === '0' && cached?.receiptNumber) {
      await claimVerifiedStkReceipt(cached.receiptNumber, checkoutRequestId, cached.paidAmount || cached.expectedAmount);
    }
    res.json(response.data);
  } catch (error) {
    const errData = error.response?.data;
    if (isStillProcessing(errData?.errorCode, errData?.errorMessage)) {
      return res.json({ ResultCode: 'PENDING', ResultDesc: 'Processing on handset.' });
    }
    res.status(500).json({ error: 'Failed to query STK status' });
  }
});

router.post('/api/callback', smallJson, async (req, res) => {
  if (ALLOWED_CALLBACK_IPS.length > 0 && !ALLOWED_CALLBACK_IPS.includes(req.ip)) {
    pushAuditLog({ event: 'STK_CALLBACK_IP_BLOCKED', ip: req.ip, timestamp: new Date().toISOString() });
    return res.status(403).json({ ResultCode: 1, ResultDesc: 'Forbidden' });
  }

  if (MPESA_CALLBACK_SECRET) {
    const provided = String(req.query?.token || '');
    if (!verifySecret(provided, MPESA_CALLBACK_SECRET)) {
      pushAuditLog({ event: 'STK_CALLBACK_UNAUTHORIZED', ip: req.ip, timestamp: new Date().toISOString() });
      return res.status(403).json({ ResultCode: 1, ResultDesc: 'Forbidden' });
    }
  }

  const cb = req.body?.Body?.stkCallback;
  const cid = cb?.CheckoutRequestID;
  if (cid) {
    const existing = await loadTransaction(cid);
    if (existing) {
      // Only skip if already paid AND receiptNumber is captured (prevents stk-query race condition)
      if (existing.status === 'paid' && existing.receiptNumber) {
        return res.json({ ResultCode: 0, ResultDesc: 'Accepted' });
      }

      const resultCode = Number(cb.ResultCode);
      const items = Array.isArray(cb.CallbackMetadata?.Item) ? cb.CallbackMetadata.Item : [];
      const receiptNumber = resultCode === 0 ? items.find((i) => i.Name === 'MpesaReceiptNumber')?.Value || null : null;
      const paidAmount = resultCode === 0 ? Number(items.find((i) => i.Name === 'Amount')?.Value || 0) : 0;

      if (resultCode === 0 && Number.isFinite(existing.expectedAmount) && paidAmount < existing.expectedAmount) {
        await persistTransaction(cid, {
          ...existing,
          status: 'failed',
          resultCode: 'AMOUNT_MISMATCH',
          resultDesc: `Paid amount (KES ${paidAmount}) is less than expected (KES ${existing.expectedAmount}).`,
          receiptNumber,
          paidAmount,
          updatedAt: new Date().toISOString(),
        });
        pushAuditLog({ event: 'STK_AMOUNT_MISMATCH', expectedAmount: existing.expectedAmount, paidAmount, receiptNumber, checkoutRequestId: cid, timestamp: new Date().toISOString() });
        return res.json({ ResultCode: 0, ResultDesc: 'Accepted' });
      }

      await persistTransaction(cid, {
        ...existing,
        status: resultCode === 0 ? 'paid' : 'failed',
        resultCode: String(resultCode),
        resultDesc: String(cb.ResultDesc || ''),
        receiptNumber,
        paidAmount,
        updatedAt: new Date().toISOString(),
      });

      if (resultCode === 0 && receiptNumber) {
        await claimVerifiedStkReceipt(receiptNumber, cid, paidAmount);
      }

      pushAuditLog({ event: 'STK_CALLBACK', resultCode, paidAmount, receiptNumber, checkoutRequestId: cid, timestamp: new Date().toISOString() });
    }
  }
  res.json({ ResultCode: 0, ResultDesc: 'Accepted' });
});

router.get('/api/payment-status/:checkoutRequestId', queryLimiter, async (req, res) => {
  const record = await loadTransaction(req.params.checkoutRequestId);
  if (!record) return res.status(404).json({ status: 'unknown', message: 'Transaction not found.' });
  res.json(record);
});

router.get('/api/admin/mpesa-transactions', requireAdminSession, async (req, res) => {
  try {
    if (SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY) {
      const { data } = await axios.get(
        `${SUPABASE_URL}/rest/v1/mpesa_transactions?select=checkout_request_id,status,expected_amount,paid_amount,result_code,result_desc,receipt_number,order_saved,ticket_code,updated_at&order=updated_at.desc&limit=200`,
        { headers: sbHeaders(), timeout: 8000 }
      );
      const rows = Array.isArray(data) ? data : [];
      return res.json({
        ok: true,
        source: 'supabase',
        transactions: rows.map((row) => ({
          checkoutRequestId: row.checkout_request_id,
          status: row.status || 'pending',
          expectedAmount: Number(row.expected_amount || 0),
          paidAmount: Number(row.paid_amount || 0),
          resultCode: row.result_code ?? null,
          resultDesc: row.result_desc ?? '',
          receiptNumber: row.receipt_number ?? null,
          orderSaved: Boolean(row.order_saved),
          ticketCode: row.ticket_code ?? null,
          updatedAt: row.updated_at,
        })),
      });
    }

    const fallback = Array.from(callbackResults.entries())
      .map(([checkoutRequestId, rec]) => ({
        checkoutRequestId,
        status: rec.status || 'pending',
        expectedAmount: Number(rec.expectedAmount || 0),
        paidAmount: Number(rec.paidAmount || 0),
        resultCode: rec.resultCode ?? null,
        resultDesc: rec.resultDesc ?? '',
        receiptNumber: rec.receiptNumber ?? null,
        orderSaved: Boolean(rec.orderSaved),
        ticketCode: rec.ticketCode ?? null,
        updatedAt: rec.updatedAt || new Date().toISOString(),
      }))
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

    return res.json({ ok: true, source: 'memory', transactions: fallback });
  } catch (err) {
    console.error('Admin M-Pesa Transactions Error:', err.response?.data || err.message);
    return res.status(500).json({ error: 'Failed to load M-Pesa transactions.' });
  }
});

export default router;