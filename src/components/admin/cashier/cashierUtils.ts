export interface BlockedPhone {
  id: number;
  phone: string;
  reason: string;
}

export type OrderPaymentKind = 'cash' | 'card' | 'mpesa' | 'pending' | 'excluded';

export const getOrderPaymentKind = (order: any): OrderPaymentKind => {
  const status = String(order?.status || '').toUpperCase();
  if (
    status.includes('NO-SHOW') ||
    status.includes('CANCELLED') ||
    status.includes('VOIDED') ||
    status.includes('RELEASED')
  ) {
    return 'excluded';
  }
  if (
    status.includes('VERIFY SMS') ||
    status.includes('PENDING') ||
    status.includes('AWAITING') ||
    status.includes('UNVERIFIED')
  ) {
    return 'pending';
  }

  const method = String(order?.payment_method || '').toUpperCase();
  const desc = String(order?.unit_booked || '').toUpperCase();

  if (
    method.includes('CARD') ||
    method.includes('PDQ') ||
    status.includes('CARD') ||
    status.includes('PDQ')
  ) {
    return 'card';
  }
  if (
    method.includes('CASH') ||
    status.includes('CASH') ||
    desc.includes('[CASH:')
  ) {
    return 'cash';
  }
  return 'mpesa';
};

export const isCashOrder = (orderOrStatus: any = '') => {
  if (typeof orderOrStatus === 'string') {
    const upper = orderOrStatus.toUpperCase();
    if (
      upper.includes('NO-SHOW') ||
      upper.includes('CANCELLED') ||
      upper.includes('VOIDED') ||
      upper.includes('RELEASED')
    ) {
      return false;
    }
    return upper.includes('CASH');
  }
  return getOrderPaymentKind(orderOrStatus) === 'cash';
};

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