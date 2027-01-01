const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000').replace(/\/$/, '');

export interface CheckoutCartItemPayload {
  id: number;
  qty: number;
}

export const submitCashOrder = async (payload: {
  customerName: string;
  phone: string;
  tableNumber: string;
  itemsDescription: string;
  ticketCode: string;
  cartItems: CheckoutCartItemPayload[];
}) => {
  const res = await fetch(`${API_BASE_URL}/api/orders/cash`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, data };
};

export const initiateStkPush = async (
  payload: {
    phone: string;
    amount: number;
    cartItems: CheckoutCartItemPayload[];
    table: string;
    idempotencyKey: string;
  }
) => {
  const res = await fetch(`${API_BASE_URL}/api/stk-push`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-idempotency-key': payload.idempotencyKey,
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, data };
};

export const queryStkStatus = async (checkoutRequestId: string) => {
  const res = await fetch(`${API_BASE_URL}/api/stk-query`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ checkoutRequestId }),
  });
  return res.json().catch(() => ({}));
};

export const confirmPaidOrder = async (payload: {
  checkoutRequestId: string;
  customerName: string;
  phone: string;
  tableNumber: string;
  itemsDescription: string;
  ticketCode: string;
}) => {
  const res = await fetch(`${API_BASE_URL}/api/orders/confirm`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, data };
};