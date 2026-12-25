import axios from 'axios';
import {
  SUPABASE_URL,
  SUPABASE_SERVICE_ROLE_KEY,
  MAX_AUDIT_LOGS,
  MAX_CALLBACK_RECORDS,
  MAX_FAILED_ATTEMPTS,
  LOCKOUT_MS,
  sbHeaders,
} from './config.js';

export const auditLogs = [];
export const callbackResults = new Map();
const rateLimitStore = new Map();
const loginLockouts = new Map();

export function pushAuditLog(entry) {
  auditLogs.push(entry);
  if (auditLogs.length > MAX_AUDIT_LOGS) auditLogs.shift();
  if (SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY) {
    axios
      .post(
        `${SUPABASE_URL}/rest/v1/audit_logs`,
        {
          event: entry.event,
          actor: entry.name || entry.phone || 'system',
          role: entry.role || null,
          details: entry,
        },
        { headers: sbHeaders(), timeout: 5000 }
      )
      .catch(() => {});
  }
}

export function setCallbackResult(id, value) {
  if (callbackResults.size >= MAX_CALLBACK_RECORDS) {
    const oldestKey = callbackResults.keys().next().value;
    if (oldestKey) callbackResults.delete(oldestKey);
  }
  callbackResults.set(id, value);
}

export function createRateLimiter(maxRequests, windowMs, label) {
  return (req, res, next) => {
    const key = `${label}:${req.ip || 'unknown'}`;
    const now = Date.now();
    const record = rateLimitStore.get(key) || { count: 0, resetAt: now + windowMs };
    if (now > record.resetAt) {
      record.count = 0;
      record.resetAt = now + windowMs;
    }
    record.count += 1;
    rateLimitStore.set(key, record);
    if (record.count > maxRequests) {
      res.setHeader('Retry-After', String(Math.ceil((record.resetAt - now) / 1000)));
      return res.status(429).json({ error: 'Too many requests. Please wait a moment and retry.' });
    }
    next();
  };
}

export const stkLimiter = createRateLimiter(5, 60_000, 'stk');
export const queryLimiter = createRateLimiter(30, 60_000, 'query');
export const aiLimiter = createRateLimiter(12, 60_000, 'ai');
export const loginLimiter = createRateLimiter(10, 15 * 60_000, 'login');
export const orderLimiter = createRateLimiter(15, 60_000, 'order');

setInterval(() => {
  const now = Date.now();
  for (const [k, v] of rateLimitStore.entries()) if (now > v.resetAt) rateLimitStore.delete(k);
  for (const [k, v] of loginLockouts.entries()) {
    if (v.lockedUntil && now > v.lockedUntil + LOCKOUT_MS) loginLockouts.delete(k);
  }
}, 60_000).unref();

function persistLockout(lockKey, attempts, lockedUntil) {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) return;
  axios
    .post(
      `${SUPABASE_URL}/rest/v1/auth_lockouts`,
      {
        lock_key: lockKey,
        attempts,
        locked_until: lockedUntil,
        updated_at: new Date().toISOString(),
      },
      { headers: { ...sbHeaders(), Prefer: 'resolution=merge-duplicates' }, timeout: 5000 }
    )
    .catch(() => {});
}

export function checkLockout(lockKey) {
  const lock = loginLockouts.get(lockKey) || { attempts: 0, lockedUntil: 0 };
  if (lock.lockedUntil > Date.now()) {
    const secs = Math.ceil((lock.lockedUntil - Date.now()) / 1000);
    return {
      locked: true,
      message: `Account temporarily locked. Try again in ${Math.floor(secs / 60)}m ${secs % 60}s.`,
    };
  }
  return { locked: false, lock };
}

export function recordFail(lockKey, lock) {
  const next = lock.attempts + 1;
  const lockedUntil = next >= MAX_FAILED_ATTEMPTS ? Date.now() + LOCKOUT_MS : 0;
  loginLockouts.set(lockKey, { attempts: next, lockedUntil });
  persistLockout(lockKey, next, lockedUntil);
  return lockedUntil
    ? 'Too many failed attempts. Locked for 5 minutes.'
    : `Invalid credentials. ${MAX_FAILED_ATTEMPTS - next} attempt(s) left.`;
}

export function clearLockout(lockKey) {
  loginLockouts.delete(lockKey);
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) return;
  axios
    .delete(`${SUPABASE_URL}/rest/v1/auth_lockouts?lock_key=eq.${encodeURIComponent(lockKey)}`, {
      headers: sbHeaders(),
      timeout: 5000,
    })
    .catch(() => {});
}