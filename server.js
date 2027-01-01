import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import cors from 'cors';
import { PORT, SHORTCODE, TILL_NUMBER, GEMINI_API_KEY, ALLOWED_ORIGINS } from './server/config.js';
import adminRoutes from './server/routes/adminRoutes.js';
import adminResetRoutes from './server/routes/adminResetRoutes.js';
import staffRoutes from './server/routes/staffRoutes.js';
import mpesaRoutes from './server/routes/mpesaRoutes.js';
import orderRoutes from './server/routes/orderRoutes.js';
import groupPayRoutes from './server/routes/groupPayRoutes.js';
import manualTillRoutes from './server/routes/manualTillRoutes.js';
import tableTabsRoutes from './server/routes/tableTabsRoutes.js';
import djRoutes from './server/routes/djRoutes.js';
import aiRoutes from './server/routes/aiRoutes.js';
import pushRoutes from './server/routes/pushRoutes.js';
import opsFeaturesRoutes, { sendDailyZReportEmail } from './server/routes/opsFeaturesRoutes.js';

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use((req, res, next) => {
  req.requestId = crypto.randomUUID();
  res.setHeader('X-Request-ID', req.requestId);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '0');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
  next();
});

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || ALLOWED_ORIGINS.includes(origin.replace(/\/+$/, ''))) return callback(null, true);
      return callback(new Error('Blocked by CORS policy'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-admin-key', 'x-idempotency-key'],
  })
);

process.on('uncaughtException', (err) => console.error('❌ Uncaught Exception:', err));
process.on('unhandledRejection', (reason) => console.error('❌ Unhandled Rejection:', reason));

app.get('/', (req, res) =>
  res.json({ status: 'ok', service: 'Rapid Lounge Voi Backend', aiReady: Boolean(GEMINI_API_KEY) })
);
app.get('/healthz', (req, res) => res.status(200).send('OK'));

app.use(adminRoutes);
app.use(adminResetRoutes);
app.use(staffRoutes);
app.use(mpesaRoutes);
app.use(orderRoutes);
app.use(groupPayRoutes);
app.use(manualTillRoutes);
app.use(tableTabsRoutes);
app.use(djRoutes);
app.use(aiRoutes);
app.use(pushRoutes);
app.use(opsFeaturesRoutes);

app.use((err, req, res, _next) => {
  if (err?.message === 'Blocked by CORS policy') return res.status(403).json({ error: 'Origin not allowed.' });
  if (err?.type === 'entity.too.large') return res.status(413).json({ error: 'Request payload too large.' });
  res.status(500).json({ error: 'Internal server error.' });
});

// Automatic nightly Z-Report email (runs once per day at 04:00 EAT when Resend is configured)
let lastAutoZReportDate = '';
setInterval(() => {
  const eatNow = new Date(Date.now() + 3 * 60 * 60 * 1000);
  if (eatNow.getUTCHours() === 4 && eatNow.getUTCMinutes() < 5) {
    const yesterdayEat = new Date(eatNow.getTime() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    if (lastAutoZReportDate !== yesterdayEat && process.env.RESEND_API_KEY && (process.env.ZREPORT_EMAIL_TO || process.env.ADMIN_EMAIL)) {
      lastAutoZReportDate = yesterdayEat;
      sendDailyZReportEmail(yesterdayEat).catch((err) =>
        console.error('Auto Z-Report Email Error:', err.message)
      );
    }
  }
}, 5 * 60 * 1000).unref();

const server = app.listen(PORT, () =>
  console.log(`🚀 Rapid Lounge SECURED server (Shortcode ${SHORTCODE} → Till ${TILL_NUMBER}) on port ${PORT}`)
);
server.headersTimeout = 65_000;
server.requestTimeout = 60_000;
server.keepAliveTimeout = 30_000;