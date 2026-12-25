import { useRef, useState, useEffect } from 'react';
import { supabase } from '../../supabaseClient';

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
  const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000';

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
      const data = await response.json();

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
        return;
      }

      const checkoutReqId = data.CheckoutRequestID;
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
              setErrorMessage('M-Pesa payment prompt timed out before PIN was entered.');
              setPaymentStep('error');
            }
            return;
          }

          if (resultCode === '0') {
            stopPolling();
            inFlightRef.current = false;
            const ticketCode = 'RL-VIP-' + Math.floor(100000 + Math.random() * 900000);
            const receipt = queryData.MpesaReceiptNumber
              ? `[${queryData.MpesaReceiptNumber}]`
              : '';

            await supabase.from('reservations').insert([
              {
                customer_name: customerName.trim(),
                phone: activePhone,
                date: safeDate,
                time: activeBookingUnit?.category === 'room' ? '14:00' : '21:00',
                guests:
                  activeBookingUnit?.category === 'table'
                    ? `${seatsToBook} Seats`
                    : `${roomGuests} Guests (${nightsCount} Night${nightsCount > 1 ? 's' : ''})`,
                unit_booked: `${activeBookingUnit?.name} [${activeBookingUnit?.zone}]${
                  roomNotes.trim() ? ` - Note: ${roomNotes.trim()}` : ''
                }`,
                total_amount: totalPayable,
                ticket_code: ticketCode,
                payment_status: `Verified KES ${totalPayable} ${receipt} via Till 1815773`,
                status: 'Confirmed',
                checkout_request_id: checkoutReqId,
              },
            ]);

            setShowPaymentModal(false);
            onSuccess(ticketCode);
            return;
          }

          stopPolling();
          inFlightRef.current = false;
          setErrorMessage(
            queryData.ResultDesc || 'Payment cancelled or declined on M-Pesa.'
          );
          setPaymentStep('error');
        } catch {
          if (attempts >= 20) {
            stopPolling();
            inFlightRef.current = false;
            setErrorMessage('Could not confirm M-Pesa payment status.');
            setPaymentStep('error');
          }
        }
      }, 3000);
    } catch {
      inFlightRef.current = false;
      setErrorMessage('Backend payment server offline. Start node server.js on port 5000.');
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