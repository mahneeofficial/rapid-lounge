import { useRef, useState, useEffect } from 'react';
import { emitCustomerNotification } from '../notifications/notificationCatalog';

interface UseMpesaBookingParams {
  activeBookingUnit: any | null;
  roomModalUnit: any | null;
  bookingDate: string;
  checkInDate: string;
  todayStr: string;
  seatsToBook: number;
  roomGuests: number;
  nightsCount: number;
  roomNotes: string;
  totalPayable: number;
  customerName: string;
  customerPhone: string;
  onSuccess: (ticketCode: string) => void;
}

const createIdempotencyKey = () => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `rl-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
};

const isStillProcessingResponse = (data: any): boolean => {
  const code = String(data?.ResultCode ?? data?.errorCode ?? '').trim().toUpperCase();
  const desc = String(data?.ResultDesc ?? data?.errorMessage ?? data?.error ?? '').toLowerCase();
  if (code === 'PENDING' || code === '' || code === '500.001.1001') return true;
  if (desc.includes('still under processing') || desc.includes('under processing') || desc.includes('processing on handset')) {
    return true;
  }
  return false;
};

export const useMpesaBooking = ({
  activeBookingUnit,
  roomModalUnit,
  bookingDate,
  checkInDate,
  todayStr,
  seatsToBook,
  roomGuests,
  nightsCount,
  roomNotes,
  totalPayable,
  customerName,
  customerPhone,
  onSuccess,
}: UseMpesaBookingParams) => {
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [paymentStep, setPaymentStep] = useState<'prompt' | 'processing' | 'error'>('prompt');
  const [errorMessage, setErrorMessage] = useState('');

  const pollTimerRef = useRef<number | null>(null);
  const inFlightRef = useRef(false);
  const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000').replace(/\/$/, '');

  const stopPolling = () => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  };

  useEffect(() => () => stopPolling(), []);

  const confirmMpesaPayment = async (phoneToUse?: string) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    stopPolling();

    const activePhone = phoneToUse || customerPhone;
    const rawDate = roomModalUnit ? checkInDate : bookingDate;
    const safeDate = rawDate && /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : todayStr;
    const idempotencyKey = createIdempotencyKey();

    setPaymentStep('processing');
    setErrorMessage('');
    try {
      const response = await fetch(`${API_BASE_URL}/api/stk-push`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-idempotency-key': idempotencyKey,
        },
        body: JSON.stringify({
          phone: activePhone,
          amount: totalPayable,
          unitBooking: {
            unitId: activeBookingUnit?.id || activeBookingUnit?.unit_id,
            seats: seatsToBook,
            nights: nightsCount,
          },
          table: activeBookingUnit?.unit_id || 'RapidLoungeVoi',
          idempotencyKey,
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok || String(data.ResponseCode) !== '0' || !data.CheckoutRequestID) {
        const detailedReason =
          data?.details?.errorMessage ||
          data?.details?.ResponseDescription ||
          data?.errorMessage ||
          data?.error ||
          'M-Pesa STK push failed.';
        inFlightRef.current = false;
        setErrorMessage(detailedReason);
        setPaymentStep('error');
        emitCustomerNotification('payment_failed', detailedReason);
        return;
      }

      const checkoutReqId = data.CheckoutRequestID;
      emitCustomerNotification(
        'mpesa_stk_sent',
        `Check ${activePhone} and enter your M-Pesa PIN for KES ${totalPayable.toLocaleString()}.`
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
          const queryData = await queryRes.json().catch(() => ({}));
          const resultCode = String(queryData.ResultCode ?? '').trim();

          if (isStillProcessingResponse(queryData)) {
            if (attempts >= 20) {
              stopPolling();
              inFlightRef.current = false;
              const timeoutMsg =
                'M-Pesa is still processing or timed out before PIN entry. Check your M-Pesa SMS before retrying.';
              setErrorMessage(timeoutMsg);
              setPaymentStep('error');
              emitCustomerNotification('payment_failed', timeoutMsg);
            }
            return;
          }

          if (resultCode === '0') {
            stopPolling();
            try {
              const confirmRes = await fetch(`${API_BASE_URL}/api/reservations/confirm`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  checkoutRequestId: checkoutReqId,
                  customerName: customerName.trim(),
                  phone: activePhone,
                  date: safeDate,
                  time: activeBookingUnit?.category === 'room' ? '2:00 PM' : '9:00 PM',
                  guests:
                    activeBookingUnit?.category === 'table'
                      ? `${seatsToBook} Seats`
                      : `${roomGuests} Guests (${nightsCount} Night${nightsCount > 1 ? 's' : ''})`,
                  unitBooked: `${activeBookingUnit?.name} [${activeBookingUnit?.zone}]${
                    roomNotes.trim() ? ` - Note: ${roomNotes.trim()}` : ''
                  }`,
                }),
              });
              const confirmData = await confirmRes.json().catch(() => ({}));
              inFlightRef.current = false;
              if (!confirmRes.ok) {
                const errMsg = confirmData?.error || 'Could not confirm reservation.';
                setErrorMessage(errMsg);
                setPaymentStep('error');
                emitCustomerNotification('payment_failed', errMsg);
                return;
              }
              setShowPaymentModal(false);
              const isRoom = activeBookingUnit?.category === 'room';
              emitCustomerNotification(
                isRoom ? 'room_booking_confirmed' : 'vip_booth_confirmed',
                `${activeBookingUnit?.name} confirmed for ${safeDate}. Ticket: ${confirmData.ticketCode}`
              );
              onSuccess(confirmData.ticketCode);
            } catch {
              inFlightRef.current = false;
              const netMsg = `Payment succeeded on M-Pesa (Ref: ${checkoutReqId}), but the connection dropped while saving your booking. Do NOT pay again—show your M-Pesa SMS at the gate or counter.`;
              setErrorMessage(netMsg);
              setPaymentStep('error');
              emitCustomerNotification('payment_failed', netMsg);
            }
            return;
          }

          stopPolling();
          inFlightRef.current = false;
          const failMsg = queryData.ResultDesc || 'Payment cancelled or declined on M-Pesa.';
          setErrorMessage(failMsg);
          setPaymentStep('error');
          emitCustomerNotification('payment_failed', failMsg);
        } catch {
          if (attempts >= 20) {
            stopPolling();
            inFlightRef.current = false;
            const netMsg = 'Could not confirm M-Pesa payment status.';
            setErrorMessage(netMsg);
            setPaymentStep('error');
            emitCustomerNotification('payment_failed', netMsg);
          }
        }
      }, 3000);
    } catch {
      inFlightRef.current = false;
      setErrorMessage('Backend payment server offline. Please try again shortly.');
      setPaymentStep('error');
    }
  };

  return {
    showPaymentModal,
    setShowPaymentModal,
    paymentStep,
    setPaymentStep,
    errorMessage,
    setErrorMessage,
    stopPolling,
    confirmMpesaPayment,
  };
};