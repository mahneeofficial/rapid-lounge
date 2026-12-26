import { useEffect, useRef, useState } from 'react';
import type { CartItem } from './types';
import { emitCustomerNotification } from '../notifications/notificationCatalog';

export interface SubmittedOrder {
  ticketCode: string;
  method: 'mpesa' | 'cash';
  total: number;
  table: string;
}

const createIdempotencyKey = () => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `rl-bar-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
};

export const useMenuCheckout = (cart: CartItem[]) => {
  const [tableNumber, setTableNumber] = useState('Table MAIN-01');
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'mpesa' | 'cash'>('mpesa');
  const [submitting, setSubmitting] = useState(false);
  const [stkStatusMsg, setStkStatusMsg] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [orderSubmitted, setOrderSubmitted] = useState<SubmittedOrder | null>(null);

  const pollTimerRef = useRef<number | null>(null);
  const inFlightRef = useRef(false);

  const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000').replace(/\/$/, '');
  const cartTotal = cart.reduce((sum, item) => sum + item.price * item.qty, 0);

  const stopPolling = () => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  };

  useEffect(() => () => stopPolling(), []);

  const handleCheckout = async (e: React.FormEvent) => {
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

    const ticketCode = `RL-BAR-${Math.floor(10000 + Math.random() * 90000)}`;
    const itemsDescription = cart.map((i) => `${i.qty}x ${i.name}`).join(', ');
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
        const finalTotal = data.total || cartTotal;
        setOrderSubmitted({
          ticketCode: finalCode,
          method: 'cash',
          total: finalTotal,
          table: tableNumber.trim(),
        });
        emitCustomerNotification(
          'order_received',
          `Cash order ${finalCode} sent to the bar for ${tableNumber.trim()}. Pay KES ${Number(finalTotal).toLocaleString()} on delivery.`
        );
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
          amount: cartTotal,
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
        `Check ${phone.trim()} and enter your M-Pesa PIN for KES ${cartTotal.toLocaleString()}.`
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
                itemsDescription,
                ticketCode,
              }),
            });
            const confirmData = await confirmRes.json().catch(() => ({}));
            inFlightRef.current = false;
            setSubmitting(false);
            setStkStatusMsg(null);
            if (confirmRes.ok) {
              const finalCode = confirmData.ticketCode || ticketCode;
              const finalTotal = confirmData.total || cartTotal;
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
    submitting,
    stkStatusMsg,
    submitError,
    orderSubmitted,
    setOrderSubmitted,
    cartTotal,
    handleCheckout,
  };
};