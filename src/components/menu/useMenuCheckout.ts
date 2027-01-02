import { useEffect, useRef, useState } from 'react';
import type { CartItem } from './types';
import {
  emitCustomerNotification,
  emitStaffNotification,
} from '../notifications/notificationCatalog';
import {
  createIdempotencyKey,
  persistOrder,
  readGuestProfile,
  readInitialTable,
  readSavedOrder,
  saveGuestProfile,
  saveGuestTable,
  type SubmittedOrder,
} from './checkoutUtils';
import {
  confirmPaidOrder,
  initiateStkPush,
  queryStkStatus,
  submitCashOrder,
} from './checkoutApi';

export type { SubmittedOrder } from './checkoutUtils';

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

  const cartTotal = cart.reduce((sum, item) => sum + item.price * item.qty, 0);

  const setTableNumber = (value: string) => {
    setTableNumberState(value);
    saveGuestTable(value);
  };

  const setCustomerName = (value: string) => {
    setCustomerNameState(value);
    saveGuestProfile(value, phone);
  };

  const setPhone = (value: string) => {
    setPhoneState(value);
    saveGuestProfile(customerName, value);
  };

  const setOrderSubmitted = (next: SubmittedOrder | null) => {
    const withTimestamp = next
      ? { ...next, createdAt: next.createdAt || new Date().toISOString() }
      : null;
    setOrderSubmittedState(withTimestamp);
    persistOrder(withTimestamp);
  };

  const stopPolling = () => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  };

  const failCheckout = (message: string) => {
    stopPolling();
    inFlightRef.current = false;
    setSubmitting(false);
    setStkStatusMsg(null);
    setSubmitError(message);
    emitCustomerNotification('payment_failed', message);
  };

  useEffect(() => () => stopPolling(), []);

  const handleCheckout = async (e: React.FormEvent, totalOverride?: number) => {
    e.preventDefault();
    if (inFlightRef.current || cart.length === 0) return;

    setSubmitError(null);
    setStkStatusMsg(null);
    stopPolling();

    const cleanName = customerName.trim();
    const cleanPhone = phone.trim();
    const cleanTable = tableNumber.trim();

    if (!cleanName || !cleanPhone) {
      setSubmitError('Please enter your full name and phone number.');
      return;
    }
    if (!cleanTable) {
      setSubmitError('Please enter your table number or room (e.g. DJ-04).');
      return;
    }

    saveGuestProfile(cleanName, cleanPhone);
    saveGuestTable(cleanTable);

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
    setSubmitting(true);

    if (paymentMethod === 'cash') {
      try {
        const { ok, data } = await submitCashOrder({
          customerName: cleanName,
          phone: cleanPhone,
          tableNumber: cleanTable,
          itemsDescription,
          ticketCode,
          cartItems,
        });
        inFlightRef.current = false;
        setSubmitting(false);

        if (!ok) {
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
          table: cleanTable,
          cashTendered,
          changeDue: finalChange,
        });

        emitCustomerNotification(
          'order_received',
          finalChange > 0
            ? `Cash order ${finalCode} sent for ${cleanTable}. Pay KES ${cashTendered?.toLocaleString()}. Waiter will bring KES ${finalChange.toLocaleString()} change.`
            : `Cash order ${finalCode} sent to the bar for ${cleanTable}. Pay KES ${finalTotal.toLocaleString()} on delivery.`
        );
        emitStaffNotification(
          'admin',
          'admin_new_order',
          `${cleanTable} Cash order ${finalCode} (KES ${finalTotal.toLocaleString()})`
        );
        if (finalChange > 0) {
          emitStaffNotification(
            'waiter',
            'waiter_cash_change',
            `${cleanTable} (${finalCode}): Guest pays KES ${cashTendered?.toLocaleString()} — bring KES ${finalChange.toLocaleString()} change.`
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
    setStkStatusMsg('Sending M-Pesa PIN prompt to your phone...');

    try {
      const { ok, data } = await initiateStkPush({
        phone: cleanPhone,
        amount: expectedTotal,
        cartItems,
        table: cleanTable,
        idempotencyKey,
      });

      if (!ok || String(data.ResponseCode) !== '0' || !data.CheckoutRequestID) {
        failCheckout(
          data?.details?.errorMessage ||
            data?.details?.ResponseDescription ||
            data?.errorMessage ||
            data?.error ||
            'M-Pesa STK Push failed.'
        );
        return;
      }

      const checkoutReqId = data.CheckoutRequestID;
      setStkStatusMsg('Prompt sent! Enter your M-Pesa PIN on your phone to confirm payment...');
      emitCustomerNotification(
        'mpesa_stk_sent',
        `Check ${cleanPhone} and enter your M-Pesa PIN for KES ${expectedTotal.toLocaleString()}.`
      );

      let attempts = 0;
      pollTimerRef.current = window.setInterval(async () => {
        attempts++;
        try {
          const queryData = await queryStkStatus(checkoutReqId);
          const resultCode = String(queryData.ResultCode ?? '').trim();

          if (resultCode === 'PENDING' || resultCode === '') {
            if (attempts >= 20) {
              failCheckout('Payment timed out before M-Pesa PIN was entered.');
            }
            return;
          }

          if (resultCode === '0') {
            stopPolling();
            try {
              const confirm = await confirmPaidOrder({
                checkoutRequestId: checkoutReqId,
                customerName: cleanName,
                phone: cleanPhone,
                tableNumber: cleanTable,
                itemsDescription: baseItemsDescription,
                ticketCode,
              });
              inFlightRef.current = false;
              setSubmitting(false);
              setStkStatusMsg(null);

              if (confirm.ok) {
                const finalTotal = confirm.data.total || expectedTotal;
                const finalCode = confirm.data.ticketCode || ticketCode;
                setOrderSubmitted({
                  ticketCode: finalCode,
                  method: 'mpesa',
                  total: finalTotal,
                  table: cleanTable,
                });
                emitCustomerNotification(
                  'payment_verified',
                  `Payment received! Order ${finalCode} (KES ${Number(finalTotal).toLocaleString()}) sent to the bar for ${cleanTable}.`
                );
                emitStaffNotification(
                  'admin',
                  'admin_new_order',
                  `${cleanTable} M-Pesa order ${finalCode} (KES ${Number(finalTotal).toLocaleString()})`
                );
              } else {
                failCheckout(confirm.data?.error || 'Could not save verified order.');
              }
            } catch {
              failCheckout(
                `Payment succeeded on M-Pesa (Ref: ${checkoutReqId}), but the connection dropped while saving your order. Do NOT pay again—show your M-Pesa SMS to a waiter.`
              );
            }
            return;
          }

          failCheckout(queryData.ResultDesc || 'Payment was cancelled or declined on M-Pesa.');
        } catch {
          if (attempts >= 20) {
            failCheckout('Could not confirm M-Pesa payment status. Order was NOT dispatched.');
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