import crypto from 'crypto';

const SESSION_SECRET =
  process.env.SESSION_SECRET ||
  process.env.ADMIN_API_KEY ||
  crypto.randomBytes(32).toString('hex');

const DEFAULT_TOKEN_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours
const IDEMPOTENCY_TTL_MS = 60 * 1000; // 60 seconds
const idempotencyStore = new Map();

// Periodically prune expired idempotency keys
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of idempotencyStore.entries()) {
    if (now > v.expiresAt) idempotencyStore.delete(k);
  }
}, 60_000).unref();

/**
 * Hash a password or staff PIN using Node's built-in scrypt + random salt.
 * Output format: scrypt:<saltHex>:<hashHex>
 */
export function hashSecret(plain) {
  const clean = String(plain || '');
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(clean, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

/**
 * Verify a plaintext password/PIN against a scrypt hash.
 * Falls back to timing-safe plaintext compare for legacy rows not yet migrated.
 */
export function verifySecret(plain, stored) {
  const input = String(plain || '');
  const target = String(stored || '');
  if (!input || !target) return false;

  if (target.startsWith('scrypt:')) {
    const [, salt, hashHex] = target.split(':');
    if (!salt || !hashHex) return false;
    const derived = crypto.scryptSync(input, salt, 64);
    const expected = Buffer.from(hashHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  }

  const a = Buffer.from(input);
  const b = Buffer.from(target);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Issue a signed, expiring session token (HMAC-SHA256).
 */
export function signSessionToken(payload, ttlMs = DEFAULT_TOKEN_TTL_MS) {
  const body = {
    ...payload,
    iat: Date.now(),
    exp: Date.now() + ttlMs,
  };
  const encoded = Buffer.from(JSON.stringify(body)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

/**
 * Verify a session token signature and expiration. Returns payload or null.
 */
export function verifySessionToken(token) {
  const parts = String(token || '').split('.');
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');

  const a = Buffer.from(providedSig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!payload.exp || Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

/**
 * Guard against duplicate STK Push / order requests within 60 seconds.
 * Returns { duplicate: true, previous } if already seen.
 */
export function checkIdempotency(key) {
  const clean = String(key || '').trim();
  if (!clean) return { duplicate: false };
  const existing = idempotencyStore.get(clean);
  if (existing && Date.now() <= existing.expiresAt) {
    return { duplicate: true, previous: existing.response };
  }
  return { duplicate: false };
}

export function saveIdempotency(key, response) {
  const clean = String(key || '').trim();
  if (!clean) return;
  idempotencyStore.set(clean, {
    response,
    expiresAt: Date.now() + IDEMPOTENCY_TTL_MS,
  });
}

/**
 * Compute authoritative order total from database prices.
 * items: [{ id, qty }], catalogMap: Map<id, unitPrice>
 */
export function computeVerifiedTotal(items, catalogMap) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('Order must contain at least one item.');
  }
  let total = 0;
  for (const item of items) {
    const qty = Math.floor(Number(item?.qty));
    const unitPrice = Number(catalogMap.get(String(item?.id)));
    if (!Number.isFinite(qty) || qty < 1 || qty > 100) {
      throw new Error('Invalid item quantity.');
    }
    if (!Number.isFinite(unitPrice) || unitPrice < 1) {
      throw new Error('Unknown or invalid menu item.');
    }
    total += Math.round(unitPrice) * qty;
  }
  return total;
}