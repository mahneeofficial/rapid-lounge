import express from 'express';
import crypto from 'crypto';
import axios from 'axios';
import {
  SHORTCODE,
  PASSKEY,
  TILL_NUMBER,
  CALLBACK_URL,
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
import { getAccessToken, resolveVerifiedAmount } from '../middleware.js';

const router = express.Router();
const smallJson = express.json({ limit: '100kb' });

// In-memory store for active group split sessions (pruned after 3 hours)
const groupSessions = new Map();
const GROUP_TTL_MS = 3 * 60 * 60 * 1000;

setInterval(() => {
  const now = Date.now();
  for (const [id, g] of groupSessions.entries()) {
    if (now - g.createdAt > GROUP_TTL_MS) groupSessions.delete(id);
  }
}, 10 * 60 * 1000).unref();

async function persistPendingGroupTx(cid, amount) {
  const record = {
    status: 'pending',
    expectedAmount: Math.round(Number(amount)),
    paidAmount: 0,
    resultCode: null,
    resultDesc: 'Awaiting M-Pesa PIN',
    receiptNumber: null,
    orderSaved: false,
    updatedAt: new Date().toISOString(),
  };
  setCallbackResult(cid, record);
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) return;
  await axios
    .post(
      `${SUPABASE_URL}/rest/v1/mpesa_transactions`,
      {
        checkout_request_id: cid,
        status: 'pending',
        expected_amount: record.expectedAmount,
        paid_amount: 0,
        result_code: null,
        result_desc: record.resultDesc,
        receipt_number: null,
        order_saved: false,
        ticket_code: null,
        updated_at: record.updatedAt,
      },
      { headers: { ...sbHeaders(), Prefer: 'resolution=merge-duplicates' }, timeout: 5000 }
    )
    .catch(() => {});
}

async function sendSingleStk(accessToken, phone, amount, accountRef) {
  const timestamp = getTimestamp();
  const password = Buffer.from(SHORTCODE + PASSKEY + timestamp).toString('base64');
  const safeRef = String(accountRef || 'RapidLoungeVoi').replace(/[^a-zA-Z0-9 -]/g, '').slice(0, 20);

  const response = await axios.post(
    `${MPESA_BASE_URL}/mpesa/stkpush/v1/processrequest`,
    {
      BusinessShortCode: SHORTCODE,
      Password: password,
      Timestamp: timestamp,
      TransactionType: 'CustomerBuyGoodsOnline',
      Amount: Math.round(amount),
      PartyA: phone,
      PartyB: TILL_NUMBER,
      PhoneNumber: phone,
      CallBackURL: CALLBACK_URL,
      AccountReference: safeRef || 'RapidLoungeVoi',
      TransactionDesc: 'Group Split Pay',
    },
    { headers: { Authorization: `Bearer ${accessToken}` }, timeout: 15000 }
  );
  return response.data;
}

async function syncContributorStatus(c) {
  if (!c.checkoutRequestId || c.status === 'paid') return c;
  let rec = callbackResults.get(c.checkoutRequestId);

  if (!rec && SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY) {
    try {
      const { data } = await axios.get(
        `${SUPABASE_URL}/rest/v1/mpesa_transactions?checkout_request_id=eq.${encodeURIComponent(c.checkoutRequestId)}&limit=1`,
        { headers: sbHeaders(), timeout: 5000 }
      );
      const row = Array.isArray(data) ? data[0] : null;
      if (row) {
        rec = {
          status: row.status,
          resultCode: row.result_code,
          resultDesc: row.result_desc,
          receiptNumber: row.receipt_number,
          paidAmount: Number(row.paid_amount || 0),
          expectedAmount: Number(row.expected_amount || 0),
        };
        setCallbackResult(c.checkoutRequestId, rec);
      }
    } catch {
      // Keep existing status
    }
  }

  if (rec && rec.status === 'paid') {
    c.status = 'paid';
    c.receiptNumber = rec.receiptNumber || null;
    c.statusMessage = 'Paid via M-Pesa';
    c.paidAt = c.paidAt || new Date().toISOString();
  } else if (rec && rec.status === 'failed') {
    c.status = 'failed';
    c.statusMessage = rec.resultDesc || 'Cancelled or declined';
  }
  return c;
}

function serializeGroup(group) {
  const paidTotal = group.contributors
    .filter((c) => c.status === 'paid')
    .reduce((sum, c) => sum + c.amount, 0);
  const allPaid = group.contributors.length > 0 && paidTotal >= group.totalAmount;

  return {
    groupId: group.groupId,
    totalAmount: group.totalAmount,
    paidTotal,
    remainingAmount: Math.max(0, group.totalAmount - paidTotal),
    allPaid,
    createdAt: new Date(group.createdAt).toISOString(),
    contributors: group.contributors.map((c) => ({
      id: c.id,
      name: c.name,
      maskedPhone: c.maskedPhone,
      amount: c.amount,
      status: c.status,
      statusMessage: c.statusMessage,
      receiptNumber: c.receiptNumber,
      paidAt: c.paidAt,
    })),
  };
}

router.post('/api/group-pay/create', stkLimiter, smallJson, getAccessToken, async (req, res) => {
  try {
    const rawContributors = Array.isArray(req.body?.contributors) ? req.body.contributors : [];
    if (rawContributors.length < 2 || rawContributors.length > 10) {
      return res.status(400).json({ error: 'Add between 2 and 10 contributors for group pay.' });
    }

    const verifiedTotal = await resolveVerifiedAmount(req.body);
    if (!Number.isFinite(verifiedTotal) || verifiedTotal < 2) {
      return res.status(400).json({ error: 'Verified total must be at least KES 2.' });
    }

    const contributors = [];
    let sumShares = 0;

    for (let i = 0; i < rawContributors.length; i++) {
      const entry = rawContributors[i] || {};
      const formattedPhone = formatPhoneNumber(entry.phone);
      if (!isValidKenyanMpesaPhone(formattedPhone)) {
        return res.status(400).json({ error: `Invalid Safaricom number for person #${i + 1}.` });
      }
      const share = Math.round(Number(entry.amount));
      if (!Number.isFinite(share) || share < 1) {
        return res.status(400).json({ error: `Invalid share amount for person #${i + 1}.` });
      }
      sumShares += share;
      contributors.push({
        id: `c-${i + 1}`,
        name: String(entry.name || `Friend ${i + 1}`).trim().slice(0, 40),
        phone: formattedPhone,
        maskedPhone: maskPhone(formattedPhone),
        amount: share,
        status: 'pending',
        statusMessage: 'Sending prompt...',
        checkoutRequestId: null,
        receiptNumber: null,
        paidAt: null,
      });
    }

    if (sumShares !== verifiedTotal) {
      return res.status(400).json({
        error: `Shares must add up exactly to KES ${verifiedTotal.toLocaleString()} (currently KES ${sumShares.toLocaleString()}).`,
      });
    }

    const groupId = `GRP-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const accountRef = req.body?.table || groupId;

    for (const c of contributors) {
      try {
        const data = await sendSingleStk(req.accessToken, c.phone, c.amount, accountRef);
        if (String(data?.ResponseCode) === '0' && data?.CheckoutRequestID) {
          c.checkoutRequestId = data.CheckoutRequestID;
          c.status = 'pending';
          c.statusMessage = 'Awaiting M-Pesa PIN';
          await persistPendingGroupTx(c.checkoutRequestId, c.amount);
        } else {
          c.status = 'failed';
          c.statusMessage = data?.errorMessage || 'Could not send prompt';
        }
      } catch (err) {
        c.status = 'failed';
        c.statusMessage = err.response?.data?.errorMessage || 'STK push failed';
      }
    }

    const group = { groupId, totalAmount: verifiedTotal, contributors, createdAt: Date.now() };
    groupSessions.set(groupId, group);
    pushAuditLog({ event: 'GROUP_PAY_CREATED', groupId, totalAmount: verifiedTotal, count: contributors.length, timestamp: new Date().toISOString() });
    res.json(serializeGroup(group));
  } catch (error) {
    res.status(400).json({ error: error.message || 'Could not start group payment.' });
  }
});

router.get('/api/group-pay/:groupId', queryLimiter, async (req, res) => {
  const group = groupSessions.get(String(req.params.groupId || '').toUpperCase());
  if (!group) return res.status(404).json({ error: 'Group payment session not found or expired.' });

  await Promise.all(group.contributors.map((c) => syncContributorStatus(c)));
  res.json(serializeGroup(group));
});

router.post('/api/group-pay/:groupId/retry/:contributorId', stkLimiter, getAccessToken, async (req, res) => {
  const group = groupSessions.get(String(req.params.groupId || '').toUpperCase());
  if (!group) return res.status(404).json({ error: 'Group payment session not found.' });

  const c = group.contributors.find((item) => item.id === req.params.contributorId);
  if (!c) return res.status(404).json({ error: 'Contributor not found.' });
  if (c.status === 'paid') return res.json(serializeGroup(group));

  try {
    const data = await sendSingleStk(req.accessToken, c.phone, c.amount, group.groupId);
    if (String(data?.ResponseCode) === '0' && data?.CheckoutRequestID) {
      c.checkoutRequestId = data.CheckoutRequestID;
      c.status = 'pending';
      c.statusMessage = 'Awaiting M-Pesa PIN';
      await persistPendingGroupTx(c.checkoutRequestId, c.amount);
    } else {
      c.status = 'failed';
      c.statusMessage = data?.errorMessage || 'Retry failed';
    }
  } catch (err) {
    c.status = 'failed';
    c.statusMessage = err.response?.data?.errorMessage || 'Retry failed';
  }
  res.json(serializeGroup(group));
});

export default router;