export type AppCurrency = 'KES' | 'USD' | 'EUR' | 'GBP';

export const CURRENCY_RATES: Record<AppCurrency, { rate: number; symbol: string }> = {
  KES: { rate: 1, symbol: 'KES' },
  USD: { rate: 0.0077, symbol: '$' },
  EUR: { rate: 0.0071, symbol: '€' },
  GBP: { rate: 0.0061, symbol: '£' },
};

export const VENUE_WHATSAPP = '254788652156';

export const BOOKING_ZONES = [
  'All Zones',
  'DJ Deck Zone',
  'VIP Booths',
  'Main Floor',
  'Verandah Garden',
  'SGR Transit',
  'Overnight Rooms',
];