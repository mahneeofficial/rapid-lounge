import { useEffect, useRef, useState } from 'react';
import type { CartItem } from './types';
import {
  emitCustomerNotification,
  emitStaffNotification,
} from '../notifications/notificationCatalog';

export interface SubmittedOrder {
  ticketCode: string;
  method: 'mpesa' | 'cash';
  total: number;
  table: string;
  cashTendered?: number | null;
  changeDue?: number;
  createdAt?: string;
}

const ACTIVE_ORDER_STORAGE_KEY = 'rl_active_order_tracker_v1';
const GUEST_PROFILE_STORAGE_KEY = 'rl_guest_profile_v1';
const GUEST_TABLE_STORAGE_KEY = 'rl_guest_table_v1';
const ORDER_EXPIRY_MS = 24 * 60 * 60 * 1000;

const readInitialTable = (): string => {
  try {
    const params = new URLSearchParams(window.location.search);
    const qrTable = params.get('table')?.trim();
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
  return 'Table MAIN-01';
};

const readGuestProfile = (): { name: string; phone: string } => {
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

const readSavedOrder = (): SubmittedOrder | null => {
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

const createIdempotencyKey = () => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `rl-bar-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
};

export const useMenuCheckout = (cart: CartItem[]) => {
  const initialProfile = readGuestProfile();
  const [tableNumber, setTableNumberState] = useState<string>(readInitialTable);
  const [customerName, setCustomerNameState] = useState<string>(initialProfile.name);
  const [phone, setPhoneState] = useState<string>(initialProfile.phone);
  const [paymentMethod, setPaymentMethod] = useState<'mpesa' | 'cash'>('mpesa');
  const [cashTendered, setCashTendered] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [stkStatusMsg, setStkStatusMsg] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [orderSubmitted, setOrderSubmittedState] = useState<SubmittedOrder | null>(readSavedOrder);

  const pollTimerRef = useRef<number | null>(null);
  const inFlightRef = useRef(false);

  const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000').replace(/\/$/, '');
  const cartTotal = cart.reduce((sum, item) => sum + item.price * item.qty, 0);

  const setTableNumber = (value: string) => {
    setTableNumberState(value);
    try {
      if (value.trim()) {
        localStorage.setItem(GUEST_TABLE_STORAGE_KEY, value.trim());
      }
    } catch {
      // Ignore storage errors
    }
  };

  const setCustomerName = (value: string) => {
    setCustomerNameState(value);
    try {
      localStorage.setItem(
        GUEST_PROFILE_STORAGE_KEY,
        JSON.stringify({ name: value, phone })
      );
    } catch {
      // Ignore storage errors
    }
  };

  const setPhone = (value: string) => {
    setPhoneState(value);
    try {
      localStorage.setItem(
        GUEST_PROFILE_STORAGE_KEY,
        JSON.stringify({ name: customerName, phone: value })
      );
    } catch {
      // Ignore storage errors
    }
  };

  const setOrderSubmitted = (next: SubmittedOrder | null) => {
    const withTimestamp = next ? { ...next, createdAt: next.createdAt || new Date().toISOString() } : null;
    setOrderSubmittedState(withTimestamp);
    try {
      if (withTimestamp) {
        localStorage.setItem(ACTIVE_ORDER_STORAGE_KEY, JSON.stringify(withTimestamp));
      } else {
        localStorage.removeItem(ACTIVE_ORDER_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  };

  const stopPolling = () => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  };

  useEffect(() => () => stopPolling(), []);

  const handleCheckout = async (e: React.FormEvent, totalOverride?: number) => {
    e.preventDefault();
    if (inFlightRef.current) return;

    setSubmitError(null);
    setStkStatusMsg(null);
    stopPolling();

    if (cart.length === 0) return;
    if (!customerName.trim() || !phone.trim()) {
      setSubmitError('Please enter your full name and phone number.');
      return;
    }
    if (!tableNumber.trim()) {
      setSubmitError('Please enter your table number or section.');
      return;
    }

    try {
      localStorage.setItem(
        GUEST_PROFILE_STORAGE_KEY,
        JSON.stringify({ name: customerName.trim(), phone: phone.trim() })
      );
      localStorage.setItem(GUEST_TABLE_STORAGE_KEY, tableNumber.trim());
    } catch {
      // Ignore storage errors
    }

    const expectedTotal =
      typeof totalOverride === 'number' && totalOverride > 0 ? totalOverride : cartTotal;

    if (paymentMethod === 'cash' && cashTendered !== null && cashTendered < expectedTotal) {
      setSubmitError(
        `Cash note (KES ${cashTendered.toLocaleString()}) is less than total (KES ${expectedTotal.toLocaleString()}). Select Exact or a larger note.`
      );
      return;
    }

    const ticketCode = `RL-BAR-${Math.floor(10000 + Math.random() * 90000)}`;
    const baseItemsDescription = cart.map((i) => `${i.qty}x ${i.name}`).join(', ');
    const changeDue =
      paymentMethod === 'cash' && cashTendered !== null && cashTendered > expectedTotal
        ? cashTendered - expectedTotal
        : 0;
    const cashNote =
      paymentMethod === 'cash' && cashTendered !== null && changeDue > 0
        ? ` [CASH: KES ${cashTendered.toLocaleString()} BRING CHANGE: KES ${changeDue.toLocaleString()}]`
        : '';
    const itemsDescription = `${baseItemsDescription}${cashNote}`;
    const cartItems = cart.map((i) => ({ id: i.id, qty: i.qty }));

    inFlightRef.current = true;

    if (paymentMethod === 'cash') {
      setSubmitting(true);
      try {
        const res = await fetch(`${API_BASE_URL}/api/orders/cash`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            customerName: customerName.trim(),
            phone: phone.trim(),
            tableNumber: tableNumber.trim(),
            itemsDescription,
            ticketCode,
            cartItems,
          }),
        });
        const data = await res.json().catch(() => ({}));

        inFlightRef.current = false;
        setSubmitting(false);

        if (!res.ok) {
          setSubmitError(data?.error || 'Could not dispatch cash order.');
          return;
        }

        const finalCode = data.ticketCode || ticketCode;
        const finalTotal = Number(data.total || expectedTotal);
        const finalChange =
          cashTendered !== null && cashTendered > finalTotal ? cashTendered - finalTotal : 0;

        setOrderSubmitted({
          ticketCode: finalCode,
          method: 'cash',
          total: finalTotal,
          table: tableNumber.trim(),
          cashTendered,
          changeDue: finalChange,
        });

        emitCustomerNotification(
          'order_received',
          finalChange > 0
            ? `Cash order ${finalCode} sent for ${tableNumber.trim()}. Pay KES ${cashTendered?.toLocaleString()}. Waiter will bring KES ${finalChange.toLocaleString()} change.`
            : `Cash order ${finalCode} sent to the bar for ${tableNumber.trim()}. Pay KES ${finalTotal.toLocaleString()} on delivery.`
        );
        emitStaffNotification(
          'admin',
          'admin_new_order',
          `${tableNumber.trim()} Cash order ${finalCode} (KES ${finalTotal.toLocaleString()})`
        );
        if (finalChange > 0) {
          emitStaffNotification(
            'waiter',
            'waiter_cash_change',
            `${tableNumber.trim()} (${finalCode}): Guest pays KES ${cashTendered?.toLocaleString()} — bring KES ${finalChange.toLocaleString()} change.`
          );
        }
        setCashTendered(null);
      } catch {
        inFlightRef.current = false;
        setSubmitting(false);
        setSubmitError('Order server offline. Please try again shortly.');
      }
      return;
    }

    const idempotencyKey = createIdempotencyKey();
    setSubmitting(true);
    setStkStatusMsg('Sending M-Pesa PIN prompt to your phone...');

    try {
      const response = await fetch(`${API_BASE_URL}/api/stk-push`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-idempotency-key': idempotencyKey,
        },
        body: JSON.stringify({
          phone: phone.trim(),
          amount: expectedTotal,
          cartItems,
          table: tableNumber.trim(),
          idempotencyKey,
        }),
      });
      const data = await response.json();

      if (!response.ok || String(data.ResponseCode) !== '0' || !data.CheckoutRequestID) {
        const reason =
          data?.details?.errorMessage ||
          data?.details?.ResponseDescription ||
          data?.errorMessage ||
          data?.error ||
          'M-Pesa STK Push failed.';
        inFlightRef.current = false;
        setSubmitError(reason);
        setStkStatusMsg(null);
        setSubmitting(false);
        emitCustomerNotification('payment_failed', reason);
        return;
      }

      const checkoutReqId = data.CheckoutRequestID;
      setStkStatusMsg('Prompt sent! Enter your M-Pesa PIN on your phone to confirm payment...');
      emitCustomerNotification(
        'mpesa_stk_sent',
        `Check ${phone.trim()} and enter your M-Pesa PIN for KES ${expectedTotal.toLocaleString()}.`
      );

      let attempts = 0;
      pollTimerRef.current = window.setInterval(async () => {
        attempts++;
        try {
          const queryRes = await fetch(`${API_BASE_URL}/api/stk-query`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ checkoutRequestId: checkoutReqId }),
          });
          const queryData = await queryRes.json();
          const resultCode = String(queryData.ResultCode ?? '').trim();

          if (resultCode === 'PENDING' || resultCode === '') {
            if (attempts >= 20) {
              stopPolling();
              inFlightRef.current = false;
              setSubmitting(false);
              setStkStatusMsg(null);
              const timeoutMsg = 'Payment timed out before M-Pesa PIN was entered.';
              setSubmitError(timeoutMsg);
              emitCustomerNotification('payment_failed', timeoutMsg);
            }
            return;
          }

          if (resultCode === '0') {
            stopPolling();
            const confirmRes = await fetch(`${API_BASE_URL}/api/orders/confirm`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                checkoutRequestId: checkoutReqId,
                customerName: customerName.trim(),
                phone: phone.trim(),
                tableNumber: tableNumber.trim(),
                itemsDescription: baseItemsDescription,
                ticketCode,
              }),
            });
            const confirmData = await confirmRes.json().catch(() => ({}));
            inFlightRef.current = false;
            setSubmitting(false);
            setStkStatusMsg(null);

            if (confirmRes.ok) {
              const finalTotal = confirmData.total || expectedTotal;
              const finalCode = confirmData.ticketCode || ticketCode;
              setOrderSubmitted({
                ticketCode: finalCode,
                method: 'mpesa',
                total: finalTotal,
                table: tableNumber.trim(),
              });
              emitCustomerNotification(
                'payment_verified',
                `Payment received! Order ${finalCode} (KES ${Number(finalTotal).toLocaleString()}) sent to the bar for ${tableNumber.trim()}.`
              );
              emitStaffNotification(
                'admin',
                'admin_new_order',
                `${tableNumber.trim()} M-Pesa order ${finalCode} (KES ${Number(finalTotal).toLocaleString()})`
              );
            } else {
              const errMsg = confirmData?.error || 'Could not save verified order.';
              setSubmitError(errMsg);
              emitCustomerNotification('payment_failed', errMsg);
            }
            return;
          }

          stopPolling();
          inFlightRef.current = false;
          setSubmitting(false);
          setStkStatusMsg(null);
          const failMsg = queryData.ResultDesc || 'Payment was cancelled or declined on M-Pesa.';
          setSubmitError(failMsg);
          emitCustomerNotification('payment_failed', failMsg);
        } catch {
          if (attempts >= 20) {
            stopPolling();
            inFlightRef.current = false;
            setSubmitting(false);
            setStkStatusMsg(null);
            const netErr = 'Could not confirm M-Pesa payment status. Order was NOT dispatched.';
            setSubmitError(netErr);
            emitCustomerNotification('payment_failed', netErr);
          }
        }
      }, 3000);
    } catch {
      inFlightRef.current = false;
      setSubmitting(false);
      setStkStatusMsg(null);
      setSubmitError('Payment server offline. Please try again or choose Pay Cash.');
    }
  };

  return {
    tableNumber,
    setTableNumber,
    customerName,
    setCustomerName,
    phone,
    setPhone,
    paymentMethod,
    setPaymentMethod,
    cashTendered,
    setCashTendered,
    submitting,
    stkStatusMsg,
    submitError,
    orderSubmitted,
    setOrderSubmitted,
    cartTotal,
    handleCheckout,
  };
};