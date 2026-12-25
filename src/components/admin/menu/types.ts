export const PROMO_STORAGE_KEY = 'rl_happy_hour_promo';

export const MENU_MANAGER_CATEGORIES = [
  'Whiskey & Spirit',
  'Beers & Ciders',
  'Cocktails',
  'Nyama Choma & Grill',
  'Soft Drinks',
];

export interface HappyHourPromo {
  active: boolean;
  title: string;
  discountPercent: number;
  category: string;
  endsAt: string;
}

export interface MenuModalConfig {
  isOpen: boolean;
  title: string;
  message: string;
  type: 'confirm' | 'alert';
  action?: () => void;
}