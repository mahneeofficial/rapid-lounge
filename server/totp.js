import crypto from 'crypto';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function base32Decode(input = '') {
  const clean = String(input).toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = '';
  for (const char of clean) {
    const val = BASE32_ALPHABET.indexOf(char);
    if (val === -1) continue;
    bits += val.toString(2).padStart(5, '0');
  }
  const bytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) {
    bytes.push(parseInt(bits.slice(i, i + 8), 2));
  }
  return Buffer.from(bytes);
}

function generateHotp(secretKey, counter) {
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const hmac = crypto.createHmac('sha1', secretKey).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(code % 1_000_000).padStart(6, '0');
}

/**
 * Verifies a 6-digit TOTP code with ±1 time-step (30s) clock drift tolerance.
 */
export function verifyTotp(code, base32Secret, window = 1) {
  const cleanCode = String(code || '').replace(/\D/g, '');
  if (cleanCode.length !== 6 || !base32Secret) return false;

  const key = base32Decode(base32Secret);
  if (key.length === 0) return false;

  const currentStep = Math.floor(Date.now() / 30_000);
  const providedBuf = Buffer.from(cleanCode);

  for (let offset = -window; offset <= window; offset += 1) {
    const expected = Buffer.from(generateHotp(key, currentStep + offset));
    if (providedBuf.length === expected.length && crypto.timingSafeEqual(providedBuf, expected)) {
      return true;
    }
  }
  return false;
}