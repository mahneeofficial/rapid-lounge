import 'dotenv/config';
import express from 'express';
import axios from 'axios';
import cors from 'cors';

const app = express();
app.use(express.json());
app.use(cors());

const PORT = process.env.PORT || 5000;

const CONSUMER_KEY = process.env.SAF_CONSUMER_KEY;
const CONSUMER_SECRET = process.env.SAF_CONSUMER_SECRET;
const PASSKEY = process.env.SAF_PASSKEY;
const SHORTCODE = process.env.SAF_SHORTCODE || '1346033';
const TILL_NUMBER = process.env.SAF_TILL_NUMBER || '1815773';
const CALLBACK_URL =
  process.env.SAF_CALLBACK_URL || '[https://rapid-lounge.onrender.com/api/callback](https://rapid-lounge.onrender.com/api/callback)';
const MPESA_BASE_URL = '[https://api.safaricom.co.ke](https://api.safaricom.co.ke)';

// Audit log memory store
const auditLogs = [];

process.on('uncaughtException', (err) => {
  console.error('❌ Uncaught Exception:', err);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('❌ Unhandled Rejection at:', promise, 'reason:', reason);
});

function formatPhoneNumber(phone = '') {
  const cleaned = String(phone).replace(/\D/g, '');
  if (!cleaned) return '';

  // Handle +25407XXXXXXXX / 25401XXXXXXXX
  if (cleaned.startsWith('2540') && cleaned.length === 13) {
    return `254${cleaned.slice(4)}`;
  }
  // Handle 2547XXXXXXXX / 2541XXXXXXXX
  if (cleaned.startsWith('254') && cleaned.length === 12) {
    return cleaned;
  }
  // Handle 07XXXXXXXX / 01XXXXXXXX
  if (cleaned.startsWith('0') && cleaned.length === 10) {
    return `254${cleaned.slice(1)}`;
  }
  // Handle 7XXXXXXXX / 1XXXXXXXX
  if ((cleaned.startsWith('7') || cleaned.startsWith('1')) && cleaned.length === 9) {
    return `254${cleaned}`;
  }
  return cleaned;
}

function isValidKenyanMpesaPhone(phone) {
  return /^254(7\d{8}|1\d{8})$/.test(phone);
}

function getTimestamp() {
  const date = new Date();
  return (
    date.getFullYear() +
    ('0' + (date.getMonth() + 1)).slice(-2) +
    ('0' + date.getDate()).slice(-2) +
    ('0' + date.getHours()).slice(-2) +
    ('0' + date.getMinutes()).slice(-2) +
    ('0' + date.getSeconds()).slice(-2)
  );
}

async function getAccessToken(req, res, next) {
  try {
    const auth = Buffer.from(`${CONSUMER_KEY}:${CONSUMER_SECRET}`).toString('base64');
    const response = await axios.get(
      `${MPESA_BASE_URL}/oauth/v1/generate?grant_type=client_credentials`,
      { headers: { Authorization: `Basic ${auth}` } }
    );
    req.accessToken = response.data.access_token;
    next();
  } catch (error) {
    console.error('Safaricom Token Error:', error.response?.data || error.message);
    res.status(500).json({ error: 'Failed to authenticate with Safaricom' });
  }
}

// 0. HEALTH CHECK ENDPOINTS (Render keep-alive & status check)
app.get('/', (req, res) => {
  res.json({
    status: 'ok',
    service: 'Rapid Lounge Voi M-Pesa Backend',
    shortcode: SHORTCODE,
    tillNumber: TILL_NUMBER,
  });
});

app.get('/healthz', (req, res) => {
  res.status(200).send('OK');
});

// 1. STK PUSH ENDPOINT
app.post('/api/stk-push', getAccessToken, async (req, res) => {
  try {
    const { phone, amount, table } = req.body;
    const formattedPhone = formatPhoneNumber(phone);

    if (!isValidKenyanMpesaPhone(formattedPhone)) {
      return res.status(400).json({
        error: 'Invalid M-Pesa phone number. Use 07XXXXXXXX, 01XXXXXXXX, or +2547XXXXXXXX.',
      });
    }

    const roundedAmount = Math.round(Number(amount));
    if (!roundedAmount || roundedAmount < 1) {
      return res.status(400).json({ error: 'Amount must be at least KES 1.' });
    }

    const accessToken = req.accessToken;
    const timestamp = getTimestamp();

    // Password ALWAYS uses the Head Office / Store Shortcode (1346033)
    const password = Buffer.from(SHORTCODE + PASSKEY + timestamp).toString('base64');

    const payload = {
      BusinessShortCode: SHORTCODE,
      Password: password,
      Timestamp: timestamp,
      TransactionType: 'CustomerBuyGoodsOnline',
      Amount: roundedAmount,
      PartyA: formattedPhone,
      PartyB: TILL_NUMBER,
      PhoneNumber: formattedPhone,
      CallBackURL: CALLBACK_URL,
      AccountReference: table || 'RapidLoungeVoi',
      TransactionDesc: 'Lounge Order',
    };

    const response = await axios.post(
      `${MPESA_BASE_URL}/mpesa/stkpush/v1/processrequest`,
      payload,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );

    auditLogs.push({
      event: 'STK_DISPATCH',
      phone: formattedPhone,
      amount: roundedAmount,
      tillNumber: TILL_NUMBER,
      checkoutRequestId: response.data.CheckoutRequestID,
      timestamp: new Date().toISOString(),
    });

    console.log(
      `✅ STK Push Dispatched to ${formattedPhone} for KES ${roundedAmount} (Till ${TILL_NUMBER})`
    );
    res.json(response.data);
  } catch (error) {
    console.error('STK Push Error:', error.response?.data || error.message);
    res.status(500).json({
      error: 'Failed to initiate STK Push',
      details: error.response?.data,
    });
  }
});

// 2. STK QUERY ENDPOINT
app.post('/api/stk-query', getAccessToken, async (req, res) => {
  try {
    const { checkoutRequestId } = req.body;
    const accessToken = req.accessToken;
    const timestamp = getTimestamp();

    const password = Buffer.from(SHORTCODE + PASSKEY + timestamp).toString('base64');

    const payload = {
      BusinessShortCode: SHORTCODE,
      Password: password,
      Timestamp: timestamp,
      CheckoutRequestID: checkoutRequestId,
    };

    const response = await axios.post(
      `${MPESA_BASE_URL}/mpesa/stkpushquery/v1/query`,
      payload,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );

    res.json(response.data);
  } catch (error) {
    console.error('STK Query Error:', error.response?.data || error.message);
    res.status(500).json({ error: 'Failed to query STK status' });
  }
});

// 3. MPESA CALLBACK ENDPOINT
app.post('/api/callback', (req, res) => {
  const callbackData = req.body?.Body?.stkCallback;

  if (callbackData) {
    auditLogs.push({
      event: 'STK_CALLBACK',
      resultCode: callbackData.ResultCode,
      resultDesc: callbackData.ResultDesc,
      checkoutRequestId: callbackData.CheckoutRequestID,
      timestamp: new Date().toISOString(),
    });
    console.log('📩 M-Pesa Callback:', callbackData.ResultCode, callbackData.ResultDesc);
  }

  res.json({ ResultCode: 0, ResultDesc: 'Accepted' });
});

// 4. AUDIT RECONCILIATION LOGS ENDPOINT
app.get('/api/audit-logs', (req, res) => {
  res.json({ success: true, logs: auditLogs });
});

app.listen(PORT, () => {
  console.log(
    `🚀 Rapid Lounge PRODUCTION server (Shortcode ${SHORTCODE} → Till ${TILL_NUMBER}) on port ${PORT}`
  );
});