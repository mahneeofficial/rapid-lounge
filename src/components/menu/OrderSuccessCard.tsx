import React, { useEffect, useState } from 'react';
import { emitCustomerNotification } from '../notifications/notificationCatalog';
import { openWhatsAppReceipt, printCustomerReceipt } from './receiptUtils';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000').replace(/\/$/, '');

interface OrderSuccessCardProps {
  orderSubmitted: {
    ticketCode: string;
    method: 'mpesa' | 'cash';
    total: number;
    table: string;
  };
  onPlaceAnother: () => void;
}

interface LiveOrderStatus {
  status: string;
  claimed_by: string | null;
  delivered_at: string | null;
  unit_booked?: string | null;
  customer_name?: string | null;
  created_at?: string | null;
}

const getStepIndex = (status: string, claimedBy: string | null): number => {
  const s = (status || '').toLowerCase();
  if (s.includes('delivered') || s.includes('completed')) return 3;
  if (s.includes('dispatched') || claimedBy) return 2;
  if (s.includes('ready')) return 1;
  return 0;
};

const isFlaggedNoShow = (status: string): boolean => {
  const s = (status || '').toUpperCase();
  return s.includes('NO-SHOW') || s.includes('CANCELLED') || s.includes('VOIDED');
};

const STEPS = ['Received', 'Ready at Bar', 'On the Way', 'Delivered'];

export const OrderSuccessCard: React.FC<OrderSuccessCardProps> = ({
  orderSubmitted,
  onPlaceAnother,
}) => {
  const [live, setLive] = useState<LiveOrderStatus | null>(null);
  const [liveTime, setLiveTime] = useState(new Date().toLocaleTimeString());
  const [rating, setRating] = useState<number>(0);
  const [comment, setComment] = useState('');
  const [sendingFeedback, setSendingFeedback] = useState(false);
  const [feedbackSent, setFeedbackSent] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [disputing, setDisputing] = useState(false);
  const [disputeSent, setDisputeSent] = useState(false);
  const [disputeError, setDisputeError] = useState<string | null>(null);
  const [notifiedFlag, setNotifiedFlag] = useState(false);

  useEffect(() => {
    const clock = setInterval(() => {
      setLiveTime(new Date().toLocaleTimeString());
    }, 1000);
    return () => clearInterval(clock);
  }, []);

  useEffect(() => {
    let active = true;
    const fetchStatus = async () => {
      if (document.hidden) return;
      try {
        const res = await fetch(
          `${API_BASE}/api/orders/status/${encodeURIComponent(orderSubmitted.ticketCode)}`
        );
        if (!res.ok) return;
        const json = await res.json().catch(() => ({}));
        const data = json?.data;
        if (active && data) {
          const nextLive = data as LiveOrderStatus;
          setLive(nextLive);
          if (isFlaggedNoShow(nextLive.status || '') && !notifiedFlag) {
            setNotifiedFlag(true);
            emitCustomerNotification(
              'order_no_show_flagged',
              `Order ${orderSubmitted.ticketCode} was flagged. If you already paid cash, tap Dispute immediately.`
            );
          }
        }
      } catch {
        // Keep last known live status on transient network hiccups
      }
    };

    fetchStatus();
    const interval = setInterval(fetchStatus, 5000);
    const onVisibility = () => {
      if (!document.hidden) fetchStatus();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      active = false;
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [orderSubmitted.ticketCode, notifiedFlag]);

  const currentStep = getStepIndex(live?.status || '', live?.claimed_by || null);
  const isDelivered = currentStep === 3;
  const isNoShow = isFlaggedNoShow(live?.status || '');

  const receiptData = {
    ticketCode: orderSubmitted.ticketCode,
    table: orderSubmitted.table,
    method: orderSubmitted.method,
    total: orderSubmitted.total,
    customerName: live?.customer_name,
    unitBooked: live?.unit_booked,
    status: live?.status,
    claimedBy: live?.claimed_by,
    createdAt: live?.created_at,
  };

  const handleDisputeOrder = async () => {
    if (disputing || disputeSent) return;
    setDisputing(true);
    setDisputeError(null);
    try {
      const res = await fetch(`${API_BASE}/api/public/issues`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: 'No-Show Dispute',
          table: orderSubmitted.table,
          ticketCode: orderSubmitted.ticketCode,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDisputeError(json?.error || 'Could not send dispute right now. Please alert a waiter or use WhatsApp Help.');
        return;
      }
      setDisputeSent(true);
    } catch {
      setDisputeError('Network error sending dispute. Please check your connection and try again.');
    } finally {
      setDisputing(false);
    }
  };

  const handleSubmitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rating === 0 || sendingFeedback) return;
    setSendingFeedback(true);
    setFeedbackError(null);
    try {
      const res = await fetch(`${API_BASE}/api/public/issues`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: 'Guest Feedback',
          table: orderSubmitted.table,
          ticketCode: orderSubmitted.ticketCode,
          rating,
          message: comment.trim(),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedbackError(json?.error || 'Could not send feedback right now. Please try again.');
        return;
      }
      setFeedbackSent(true);
      setComment('');
    } catch {
      setFeedbackError('Network error sending feedback. Please try again.');
    } finally {
      setSendingFeedback(false);
    }
  };

  return (
    <div
      className={`relative overflow-hidden select-none print:hidden bg-zinc-950 border p-5 rounded-2xl text-center space-y-4 ${
        isNoShow
          ? 'border-red-500/70'
          : isDelivered
          ? 'border-emerald-500/60'
          : orderSubmitted.method === 'cash'
          ? 'border-amber-500/50'
          : 'border-emerald-500/40'
      }`}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-[0.05] rotate-[-24deg]">
        <p className="text-2xl font-black tracking-widest text-amber-400 whitespace-nowrap font-mono">
          RAPID VOI • {orderSubmitted.ticketCode}
        </p>
      </div>

      <div
        className={`relative w-12 h-12 rounded-2xl flex items-center justify-center mx-auto text-xl font-bold border ${
          isNoShow
            ? 'bg-red-500/20 text-red-400 border-red-500/40'
            : isDelivered
            ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40'
            : orderSubmitted.method === 'cash'
            ? 'bg-amber-500/10 text-amber-400 border-amber-500/30'
            : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
        }`}
      >
        {isNoShow ? '🚨' : isDelivered ? '🎉' : orderSubmitted.method === 'cash' ? '💵' : '✓'}
      </div>

      <div className="relative space-y-1">
        <h5 className="text-sm font-bold text-white">
          {isNoShow
            ? 'Order Flagged as No-Show / Cancelled'
            : isDelivered
            ? 'Order Delivered!'
            : 'Sent to Bartender Dispatch!'}
        </h5>
        <p className="text-[11px] text-zinc-400">
          {isNoShow
            ? `Status: ${live?.status || 'Flagged'}`
            : orderSubmitted.method === 'cash'
            ? `Have KES ${orderSubmitted.total.toLocaleString()} cash ready at ${orderSubmitted.table}.`
            : `Verified M-Pesa order is being prepared for ${orderSubmitted.table}.`}
        </p>
      </div>

      {isNoShow && (
        <div className="relative bg-red-500/10 border border-red-500/40 rounded-xl p-3 space-y-2 text-left">
          <p className="text-[11px] font-bold text-red-300">
            Already at your table or paid cash to a waiter? Alert the Manager right now:
          </p>
          {disputeSent ? (
            <p className="text-[11px] font-bold text-emerald-400">
              ✅ Urgent dispute sent to the Manager. Please stay at {orderSubmitted.table}.
            </p>
          ) : (
            <>
              {disputeError && (
                <p className="text-[10px] font-bold text-red-300">{disputeError}</p>
              )}
              <button
                type="button"
                disabled={disputing}
                onClick={handleDisputeOrder}
                className="w-full bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white font-extrabold py-2 rounded-lg text-[11px] transition"
              >
                {disputing ? 'Alerting Manager...' : '🚨 I Paid / Dispute This'}
              </button>
            </>
          )}
        </div>
      )}

      <div className="relative bg-zinc-900 p-3 rounded-xl text-amber-400 font-mono text-lg font-black tracking-widest border border-zinc-800">
        {orderSubmitted.ticketCode}
      </div>

      <div className="relative grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => printCustomerReceipt(receiptData)}
          className="bg-zinc-900 hover:bg-zinc-800 text-amber-400 border border-amber-500/30 font-bold py-2 rounded-xl text-[11px] transition"
        >
          Print E-Receipt
        </button>
        <button
          type="button"
          onClick={() => openWhatsAppReceipt(receiptData)}
          className="bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/40 font-bold py-2 rounded-xl text-[11px] transition"
        >
          WhatsApp Receipt
        </button>
      </div>

      {!isNoShow && (
        <div className="relative bg-zinc-900/70 border border-zinc-800/80 rounded-xl p-3 space-y-2.5 text-left">
          <div className="flex justify-between items-center text-[10px] font-mono">
            <span className="text-zinc-400 uppercase font-bold tracking-wider">Live Order Status</span>
            <span className="flex items-center gap-1.5 text-emerald-400 font-bold">
              <span className={`w-1.5 h-1.5 rounded-full bg-emerald-400 ${isDelivered ? '' : 'animate-ping'}`} />
              {isDelivered ? 'Complete' : `Live • ${liveTime}`}
            </span>
          </div>

          <div className="grid grid-cols-4 gap-1.5">
            {STEPS.map((label, idx) => {
              const done = idx <= currentStep;
              return (
                <div key={label} className="space-y-1 text-center">
                  <div className={`h-1.5 rounded-full transition-colors duration-300 ${done ? 'bg-amber-400' : 'bg-zinc-800'}`} />
                  <span className={`block text-[9px] font-mono leading-tight ${done ? 'text-white font-bold' : 'text-zinc-600'}`}>
                    {label}
                  </span>
                </div>
              );
            })}
          </div>

          <p className="text-[10px] text-zinc-300 font-mono text-center pt-1 border-t border-zinc-800/80">
            {live?.claimed_by && !isDelivered
              ? `Waiter ${live.claimed_by} is bringing your order`
              : live?.status || 'Awaiting Bartender confirmation...'}
          </p>
        </div>
      )}

      <div className="relative bg-zinc-900/80 border border-zinc-800 rounded-xl p-3 space-y-2.5 text-left">
        <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-amber-400 text-center">
          Rate Your Service (Optional)
        </p>
        {feedbackSent ? (
          <p className="text-xs font-bold text-emerald-400 text-center py-1">
            Asante! Your feedback was sent to the Manager.
          </p>
        ) : (
          <form onSubmit={handleSubmitFeedback} className="space-y-2">
            <div className="flex justify-center gap-1.5">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  aria-label={`Rate ${star} out of 5 stars`}
                  className={`text-xl leading-none transition transform hover:scale-110 ${star <= rating ? 'text-amber-400' : 'text-zinc-600'}`}
                >
                  ★
                </button>
              ))}
            </div>
            {rating > 0 && (
              <>
                <textarea
                  rows={2}
                  maxLength={240}
                  placeholder="Compliment a waiter or share a quick suggestion..."
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-2.5 py-2 text-[11px] text-white placeholder-zinc-500 focus:outline-none focus:border-amber-500 resize-none"
                />
                {feedbackError && (
                  <p className="text-[10px] text-red-400 font-bold text-center">{feedbackError}</p>
                )}
                <button
                  type="submit"
                  disabled={sendingFeedback}
                  className="w-full bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-black font-bold py-2 rounded-lg text-[11px] transition"
                >
                  {sendingFeedback ? 'Sending...' : 'Send Feedback to Manager'}
                </button>
              </>
            )}
          </form>
        )}
      </div>

      <button
        onClick={onPlaceAnother}
        className="relative w-full bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-bold py-2.5 rounded-xl text-xs transition"
      >
        Place Another Order
      </button>
    </div>
  );
};