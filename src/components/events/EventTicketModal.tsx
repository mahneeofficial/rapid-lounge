import React, { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { supabase } from '../../supabaseClient';
import { resolveTillForZone } from '../../utils/tillConfig';

export interface EventTicketTarget {
  id: number;
  title: string;
  event_date: string;
  time_slot: string;
  ticket_price?: number;
  ticket_cap?: number;
  tickets_sold?: number;
}

interface EventTicketModalProps {
  event: EventTicketTarget;
  onClose: () => void;
  onTicketBooked?: () => void;
}

const GUEST_PROFILE_STORAGE_KEY = 'rl_guest_profile_v1';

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

export const EventTicketModal: React.FC<EventTicketModalProps> = ({
  event,
  onClose,
  onTicketBooked,
}) => {
  const tillInfo = resolveTillForZone(event.title);
  const initialProfile = readGuestProfile();
  const unitPrice = Number(event.ticket_price || 0);
  const cap = Number(event.ticket_cap || 0);
  const sold = Number(event.tickets_sold || 0);
  const maxAvailable = cap > 0 ? Math.max(0, Math.min(10, cap - sold)) : 10;
  const isSoldOut = cap > 0 && maxAvailable === 0;

  const [qty, setQty] = useState(1);
  const [customerName, setCustomerName] = useState(initialProfile.name);
  const [phone, setPhone] = useState(initialProfile.phone);
  const [receiptCode, setReceiptCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [confirmedCode, setConfirmedCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const totalAmount = unitPrice * qty;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (isSoldOut) {
      setError('Sorry, this event is sold out.');
      return;
    }

    const cleanName = customerName.trim();
    const cleanPhone = phone.trim();
    const cleanReceipt = receiptCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');

    if (!cleanName || cleanPhone.length < 9) {
      setError('Please enter your full name and valid phone number.');
      return;
    }
    if (unitPrice > 0 && cleanReceipt.length < 8) {
      setError(`Pay via Till ${tillInfo.tillNumber} first, then enter your M-Pesa / Airtel SMS code (min 8 chars).`);
      return;
    }

    setSubmitting(true);
    try {
      localStorage.setItem(
        GUEST_PROFILE_STORAGE_KEY,
        JSON.stringify({ name: cleanName, phone: cleanPhone })
      );
    } catch {
      // Ignore storage errors
    }

    const ticketCode = `RL-EVT-${Math.floor(100000 + Math.random() * 900000)}`;
    const todayStr = new Date().toISOString().slice(0, 10);

    try {
      const { error: insertErr } = await supabase.from('reservations').insert([
        {
          customer_name: cleanName,
          phone: cleanPhone,
          date: event.event_date && /^\d{4}-\d{2}-\d{2}$/.test(event.event_date) ? event.event_date : todayStr,
          time: event.time_slot || '9:00 PM',
          guests: `${qty} Event Ticket${qty > 1 ? 's' : ''}`,
          unit_booked: `EVENT: ${event.title}`,
          total_amount: totalAmount,
          ticket_code: ticketCode,
          payment_status:
            unitPrice > 0
              ? `Manual Till ${tillInfo.tillNumber} [${cleanReceipt}] — ${tillInfo.verifyInstruction}`
              : 'Free Entry RSVP',
          status: unitPrice > 0 ? 'Pending SMS Check' : 'Confirmed',
        },
      ]);

      if (insertErr) {
        setError(insertErr.message || 'Could not save event ticket. Please try again.');
        setSubmitting(false);
        return;
      }

      setConfirmedCode(ticketCode);
      if (onTicketBooked) onTicketBooked();
    } catch {
      setError('Network error while saving your ticket. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const receiptText = confirmedCode
    ? `${confirmedCode} — ${event.title} (${qty} Ticket${qty > 1 ? 's' : ''}). ` +
      `Total: KES ${totalAmount.toLocaleString()}. Name: ${customerName.trim()}. ` +
      `${unitPrice > 0 ? `Ref: ${receiptCode.toUpperCase()} (Till ${tillInfo.tillNumber} — awaiting gate SMS check).` : 'Free Entry Pass.'} ` +
      `Show this single-use QR at gate to receive wristband.`
    : '';

  const whatsappUrl = confirmedCode
    ? `https://wa.me/${phone.replace(/\D/g, '').replace(/^0/, '254')}?text=${encodeURIComponent(
        `🎉 *RAPID LOUNGE VOI — EVENT TICKET*\n\n${receiptText}`
      )}`
    : '#';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(receiptText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div className="fixed inset-0 bg-black/90 backdrop-blur-md z-[120] flex items-center justify-center p-4">
      <div className="bg-zinc-900 border border-zinc-800 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl max-h-[92vh] overflow-y-auto">
        <div className="flex justify-between items-start border-b border-zinc-800 pb-3 gap-2">
          <div>
            <span className="text-[10px] font-mono uppercase tracking-wider text-amber-400 font-bold">
              Event Entry Ticket
            </span>
            <h4 className="text-base font-black text-white">{event.title}</h4>
            <p className="text-[11px] text-zinc-400 font-mono">
              {event.event_date || 'Upcoming Night'} {event.time_slot ? `• ${event.time_slot}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs flex items-center justify-center shrink-0"
            aria-label="Close ticket modal"
          >
            ✕
          </button>
        </div>

        {confirmedCode ? (
          <div className="text-center space-y-4">
            <div className="bg-zinc-950 border border-zinc-800 p-4 rounded-2xl space-y-2.5">
              <div className="bg-white p-3 rounded-xl inline-block">
                <QRCodeSVG value={confirmedCode} size={136} level="H" />
              </div>
              <p className="text-[10px] font-mono uppercase text-zinc-500">Single-Use Gate Pass</p>
              <p className="text-xl font-black font-mono text-amber-400 tracking-widest">
                {confirmedCode}
              </p>
              {unitPrice > 0 && (
                <p className="text-[10px] font-mono font-bold text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-2.5 py-1 inline-block">
                  Pending Gate SMS Check ({receiptCode.toUpperCase()})
                </p>
              )}
            </div>

            <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-2xl p-3 text-left space-y-1.5">
              <div className="flex justify-between items-center">
                <span className="text-[10px] font-mono font-bold uppercase text-emerald-400">
                  Instant E-Receipt (No SMS Fee)
                </span>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="text-[10px] font-mono font-bold text-emerald-300 hover:text-white"
                >
                  {copied ? '✓ Copied' : 'Copy'}
                </button>
              </div>
              <p className="text-[11px] font-mono text-zinc-200 leading-relaxed">{receiptText}</p>
            </div>

            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full bg-emerald-500 hover:bg-emerald-600 text-black font-bold py-3 rounded-xl text-xs flex items-center justify-center gap-2 transition"
            >
              <span>💬</span> Save / Share Pass on WhatsApp
            </a>
            <button
              type="button"
              onClick={onClose}
              className="w-full bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold py-2.5 rounded-xl text-xs transition"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3 text-xs">
            <div className="flex items-center justify-between bg-zinc-950 border border-zinc-800 rounded-xl p-3">
              <div>
                <p className="text-[10px] font-mono text-zinc-500 uppercase">Ticket Price</p>
                <p className="text-sm font-black font-mono text-amber-400">
                  {unitPrice > 0 ? `KES ${unitPrice.toLocaleString()} each` : 'FREE ENTRY'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isSoldOut}
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  className="w-8 h-8 rounded-lg bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 text-white font-bold"
                >
                  -
                </button>
                <span className="w-6 text-center font-mono font-black text-white">{qty}</span>
                <button
                  type="button"
                  disabled={isSoldOut || qty >= maxAvailable}
                  onClick={() => setQty((q) => Math.min(maxAvailable || 1, q + 1))}
                  className="w-8 h-8 rounded-lg bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 text-white font-bold"
                >
                  +
                </button>
              </div>
            </div>

            <div>
              <label className="block text-zinc-400 font-medium mb-1">Full Name</label>
              <input
                type="text"
                placeholder="Enter your full name"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-white focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-zinc-400 font-medium mb-1">
                Phone Number (M-Pesa / SMS)
              </label>
              <input
                type="tel"
                placeholder="0712345678"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-white font-mono focus:outline-none focus:border-amber-500"
              />
            </div>

            {unitPrice > 0 && (
              <div className="bg-zinc-950 border border-amber-500/30 rounded-2xl p-3.5 space-y-2">
                <p className="text-[10px] font-mono font-bold uppercase text-amber-400">
                  Pay via Buy Goods Till {tillInfo.tillNumber} (M-Pesa / Airtel)
                </p>
                <ol className="list-decimal list-inside text-[11px] font-mono text-zinc-300 space-y-0.5">
                  <li>Send <strong className="text-white">KES {totalAmount.toLocaleString()}</strong> to Till <strong className="text-amber-400">{tillInfo.tillNumber}</strong></li>
                  <li>Enter your M-Pesa / Airtel SMS receipt code below</li>
                  <li>Gate staff can also look up your booking by phone number</li>
                </ol>
                <input
                  type="text"
                  placeholder="Receipt Code (e.g. UA82K19X0P)"
                  value={receiptCode}
                  onChange={(e) => setReceiptCode(e.target.value)}
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-white font-mono uppercase focus:outline-none focus:border-amber-500"
                />
              </div>
            )}

            {error && (
              <p className="text-[11px] font-bold text-red-400 bg-red-500/10 border border-red-500/30 rounded-xl p-2.5">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting || isSoldOut}
              className="w-full bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black font-extrabold py-3 rounded-xl text-xs transition"
            >
              {isSoldOut
                ? 'Sold Out'
                : submitting
                ? 'Issuing Ticket...'
                : unitPrice > 0
                ? `Get Ticket Pass — KES ${totalAmount.toLocaleString()}`
                : `Reserve Free Pass (${qty})`}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};