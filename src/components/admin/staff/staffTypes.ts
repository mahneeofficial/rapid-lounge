export type StaffRole = 'waiter' | 'bartender' | 'chef' | 'cashier' | 'housekeeping' | 'bouncer';

export interface Waiter {
  id: number;
  name: string;
  badge: string;
  pin: string;
  role?: StaffRole;
  status: string;
  is_online: boolean;
  is_blocked: boolean;
  last_seen: string;
}

export const ROLE_LABELS: Record<StaffRole, string> = {
  waiter: 'Waiter',
  bartender: 'Bartender',
  chef: 'Kitchen Manager',
  cashier: 'Cashier / Counter',
  housekeeping: 'Room Checker / Housekeeping',
  bouncer: 'Bouncer / Gate Security',
};

export const isEncryptedPin = (pin: string) => String(pin || '').startsWith('scrypt:');