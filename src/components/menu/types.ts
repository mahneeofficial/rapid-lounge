export interface MenuItem {
  id: number;
  name: string;
  description: string;
  price: number;
  category: string;
  is_available: boolean;
  stock_quantity?: number;
  image_url?: string;
}

export interface CartItem {
  id: number;
  name: string;
  price: number;
  qty: number;
  image_url?: string;
}

export type AppCurrency = 'KES' | 'USD' | 'EUR' | 'GBP';

export interface HappyHourPromo {
  active: boolean;
  title: string;
  discountPercent: number;
  category: string;
  endsAt: string;
}

export const CURRENCY_RATES: Record<AppCurrency, { rate: number; symbol: string }> = {
  KES: { rate: 1, symbol: 'KES' },
  USD: { rate: 0.0077, symbol: '$' },
  EUR: { rate: 0.0071, symbol: '€' },
  GBP: { rate: 0.0061, symbol: '£' },
};

export const MENU_CATEGORIES = [
  'All',
  'Starters',
  'Breakfast',
  'Snacks',
  'Main Courses',
  'Accompaniments',
  'Whiskey & Spirit',
  'Beers & Ciders',
  'Cocktails',
  'Nyama Choma & Grill',
  'Soft Drinks',
];

export const PROMO_STORAGE_KEY = 'rl_happy_hour_promo';