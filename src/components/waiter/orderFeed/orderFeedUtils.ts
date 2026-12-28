export type PaymentKind = 'cash' | 'card' | 'mpesa';

export const NO_SHOW_REASONS = [
  'Guest left table before delivery',
  'Wrong table / could not locate guest',
  'Guest phone unreachable',
  'Guest cancelled verbally',
];

export const getPaymentKind = (order: any): PaymentKind => {
  const method = String(order?.payment_method || '').toUpperCase();
  const status = String(order?.status || '').toUpperCase();
  const desc = String(order?.unit_booked || '').toUpperCase();

  if (method.includes('CARD') || method.includes('PDQ') || status.includes('CARD') || status.includes('PDQ')) {
    return 'card';
  }
  if (method.includes('CASH') || status.includes('CASH') || desc.includes('[CASH:')) {
    return 'cash';
  }
  return 'mpesa';
};

export const isDeliveredStatus = (status: string = '') => {
  const up = status.toUpperCase();
  return up.includes('DELIVERED') || up.includes('COMPLETED');
};

export const isNoShowOrder = (status: string = '') => status.toUpperCase().includes('NO-SHOW');

export const parseUnitBooked = (unitBooked: string = '') => {
  const cashChangeMatch = unitBooked.match(/\[CASH:[^\]]+\]/i);
  const cashChangeNote = cashChangeMatch ? cashChangeMatch[0].replace(/^\[|\]$/g, '').trim() : '';
  const cleaned = unitBooked.replace(/\s*\[CASH:[^\]]+\]/gi, '').trim();

  const match = cleaned.match(/^(.*?)\s*\[(.*)\]$/);
  if (match) {
    return { table: match[1].trim(), items: match[2].trim(), cashChangeNote };
  }
  return { table: cleaned || 'Counter / Walk-in', items: '', cashChangeNote };
};