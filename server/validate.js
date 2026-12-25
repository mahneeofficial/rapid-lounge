export const isNonEmptyStr = (v, min = 1, max = 200) =>
  typeof v === 'string' && v.trim().length >= min && v.trim().length <= max;

export const cleanStr = (v, max = 200) =>
  String(v ?? '').trim().slice(0, max);

export const cleanEmail = (v) => {
  const s = cleanStr(v, 120);
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? s : null;
};

export const cleanPhone = (v) => {
  const digits = String(v ?? '').replace(/\D/g, '');
  return digits.length >= 9 && digits.length <= 15 ? cleanStr(v, 20) : null;
};

export const isSafeUrlOrDataImage = (v) => {
  if (!v) return true;
  if (typeof v !== 'string') return false;
  if (v.length > 2_800_000) return false;
  return v.startsWith('https://') || v.startsWith('data:image/');
};

export function pickAllowedKeys(obj, allowedKeys) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return {};
  const out = {};
  for (const key of allowedKeys) {
    if (Object.prototype.hasOwnProperty.call(obj, key)) {
      out[key] = obj[key];
    }
  }
  return out;
}