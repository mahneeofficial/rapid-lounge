export const PORT = process.env.PORT || 5000;
export const ADMIN_API_KEY = process.env.ADMIN_API_KEY || '';
export const SUPABASE_URL = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
export const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

export const CONSUMER_KEY = process.env.SAF_CONSUMER_KEY;
export const CONSUMER_SECRET = process.env.SAF_CONSUMER_SECRET;
export const PASSKEY = process.env.SAF_PASSKEY;
export const SHORTCODE = process.env.SAF_SHORTCODE || '1346033';
export const TILL_NUMBER = process.env.SAF_TILL_NUMBER || '1815773';
export const MPESA_CALLBACK_SECRET = process.env.MPESA_CALLBACK_SECRET || '';
const BASE_CALLBACK_URL = process.env.SAF_CALLBACK_URL || 'https://rapid-lounge.onrender.com/api/callback';
export const CALLBACK_URL =
  MPESA_CALLBACK_SECRET && !BASE_CALLBACK_URL.includes('token=')
    ? `${BASE_CALLBACK_URL}${BASE_CALLBACK_URL.includes('?') ? '&' : '?'}token=${encodeURIComponent(MPESA_CALLBACK_SECRET)}`
    : BASE_CALLBACK_URL;
export const MPESA_BASE_URL = 'https://api.safaricom.co.ke';

export const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
export const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

export const ALLOWED_ORIGINS = (
  process.env.ALLOWED_ORIGINS ||
  'http://localhost:5173,http://127.0.0.1:5173,https://rapid-lounge.vercel.app,https://rapid-lounge.onrender.com'
)
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

export const MAX_AUDIT_LOGS = 500;
export const MAX_CALLBACK_RECORDS = 1000;
export const MAX_FAILED_ATTEMPTS = 5;
export const LOCKOUT_MS = 5 * 60 * 1000;
export const ACTIVE_SESSION_WINDOW_MS = 2 * 60 * 1000;

export const ADMIN_WRITABLE_TABLES = new Set([
  'menu_items',
  'inventory_units',
  'lounge_settings',
  'lounge_status',
  'orders',
  'reservations',
  'waiters',
  'events',
  'vip_deposits',
  'blocked_phones',
  'shift_checklists',
  'expenses',
  'staff_issues',
  'kitchen_logs',
  'lost_and_found',
  'staff_advances',
  'maintenance_logs',
  'supplier_debts',
  'room_inspections',
  'cash_handovers',
  'bottle_keeps',
  'dj_requests',
]);

export const sbHeaders = () => ({
  apikey: SUPABASE_SERVICE_ROLE_KEY,
  Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
  'Content-Type': 'application/json',
});

export const maskPhone = (p = '') =>
  String(p).length >= 8 ? `${String(p).slice(0, 4)}****${String(p).slice(-3)}` : '***';

export function formatPhoneNumber(phone = '') {
  const c = String(phone).replace(/\D/g, '');
  if (c.startsWith('2540') && c.length === 13) return `254${c.slice(4)}`;
  if (c.startsWith('254') && c.length === 12) return c;
  if (c.startsWith('0') && c.length === 10) return `254${c.slice(1)}`;
  if ((c.startsWith('7') || c.startsWith('1')) && c.length === 9) return `254${c}`;
  return c;
}

export const isValidKenyanMpesaPhone = (p) => /^254(7\d{8}|1\d{8})$/.test(p);

export function getTimestamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}