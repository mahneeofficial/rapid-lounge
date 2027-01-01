export interface SubmittedOrder {
  ticketCode: string;
  method: 'mpesa' | 'cash';
  total: number;
  table: string;
  cashTendered?: number | null;
  changeDue?: number;
  createdAt?: string;
}

export const ACTIVE_ORDER_STORAGE_KEY = 'rl_active_order_tracker_v1';
export const GUEST_PROFILE_STORAGE_KEY = 'rl_guest_profile_v1';
export const GUEST_TABLE_STORAGE_KEY = 'rl_guest_table_v1';
const ORDER_EXPIRY_MS = 24 * 60 * 60 * 1000;

export const readInitialTable = (): string => {
  try {
    const params = new URLSearchParams(window.location.search);
    const qrTable = (params.get('table') || params.get('t') || '').trim();
    if (qrTable) {
      const formatted = qrTable.toLowerCase().startsWith('table') ? qrTable : `Table ${qrTable}`;
      localStorage.setItem(GUEST_TABLE_STORAGE_KEY, formatted);
      return formatted;
    }
    const saved = localStorage.getItem(GUEST_TABLE_STORAGE_KEY)?.trim();
    if (saved) return saved;
  } catch {
    // Ignore URL / storage errors
  }
  return '';
};

export const readGuestProfile = (): { name: string; phone: string } => {
  try {
    const raw = localStorage.getItem(GUEST_PROFILE_STORAGE_KEY);
    if (!raw) return { name: '', phone: '' };
    const parsed = JSON.parse(raw);
    return {
      name: typeof parsed?.name === 'string' ? parsed.name : '',
      phone: typeof parsed?.phone === 'string' ? parsed.phone : '',
    };
  } catch {
    return { name: '', phone: '' };
  }
};

export const saveGuestProfile = (name: string, phone: string) => {
  try {
    localStorage.setItem(GUEST_PROFILE_STORAGE_KEY, JSON.stringify({ name, phone }));
  } catch {
    // Ignore storage errors
  }
};

export const saveGuestTable = (table: string) => {
  try {
    if (table.trim()) {
      localStorage.setItem(GUEST_TABLE_STORAGE_KEY, table.trim());
    } else {
      localStorage.removeItem(GUEST_TABLE_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
};

export const readSavedOrder = (): SubmittedOrder | null => {
  try {
    const raw = localStorage.getItem(ACTIVE_ORDER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SubmittedOrder;
    if (!parsed?.ticketCode) return null;
    if (parsed.createdAt) {
      const age = Date.now() - new Date(parsed.createdAt).getTime();
      if (Number.isFinite(age) && age > ORDER_EXPIRY_MS) {
        localStorage.removeItem(ACTIVE_ORDER_STORAGE_KEY);
        return null;
      }
    }
    return parsed;
  } catch {
    return null;
  }
};

export const persistOrder = (order: SubmittedOrder | null) => {
  try {
    if (order) {
      localStorage.setItem(ACTIVE_ORDER_STORAGE_KEY, JSON.stringify(order));
    } else {
      localStorage.removeItem(ACTIVE_ORDER_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
};

export const createIdempotencyKey = () => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `rl-bar-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
};