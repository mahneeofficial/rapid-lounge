export interface BlockedPhone {
  id: number;
  phone: string;
  reason: string;
}

export const isCashOrder = (status: string = '') => status.toUpperCase().includes('CASH');

export const normalizePhoneTail = (raw: string = '') => {
  const digits = String(raw || '').replace(/\D/g, '');
  return digits.length >= 9 ? digits.slice(-9) : digits;
};

export const findFlaggedPhone = (
  phone: string = '',
  blockedPhones: BlockedPhone[]
): BlockedPhone | undefined => {
  const tail = normalizePhoneTail(phone);
  if (!tail) return undefined;
  return blockedPhones.find((b) => normalizePhoneTail(b.phone) === tail);
};