import React, { useState, useEffect } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { resolveTillForZone } from '../../utils/tillConfig';

interface WhatsAppPassModalProps {
  isOpen: boolean;
  ticketCode: string;
  customerName: string;
  phone: string;
  unitBooked: string;
  amount: number;
  onClose: () => void;
}

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000').replace(/\/$/, '');
const GRACE_PERIOD_SECONDS = 30 * 60;

const formatCountdown = (seconds: number): string => {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

export const WhatsAppPassModal: React.FC<WhatsAppPassModalProps> = ({
  isOpen,
  ticketCode,
  customerName,
  phone,
  unitBooked,
  amount,
  onClose,
}) => {
  const tillInfo = resolveTillForZone(unitBooked);
  const [manualCode, setManualCode] = useState('');
  const [showManualGuide, setShowManualGuide] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [manualFeedback, setManualFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [copiedLabel, setCopiedLabel] = useState<'code' | 'receipt' | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(GRACE_PERIOD_SECONDS);

  useEffect(() => {
    if (!isOpen || !ticketCode) return;
    const storageKey = `rl_pass_deadline_${ticketCode}`;
    let deadline = 0;

    try {
      const saved = Number(localStorage.getItem(storageKey) || 0);
      if (saved > Date.now() - GRACE_PERIOD_SECONDS * 1000) {
        deadline = saved;
      } else {
        deadline = Date.now() + GRACE_PERIOD_SECONDS * 1000;
        localStorage.setItem(storageKey, String(deadline));
      }
    } catch {
      deadline = Date.now() + GRACE_PERIOD_SECONDS * 1000;
    }

    const tick = () => {
      const remain = Math.max(0, Math.floor((deadline - Date.now()) / 1000));
      setSecondsLeft(remain);
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [isOpen, ticketCode]);

  if (!isOpen) return null;

  const cleanPhone = phone.replace(/\D/g, '');
  const formattedPhone = cleanPhone.startsWith('0')
    ? `254${cleanPhone.slice(1)}`
    : cleanPhone;

  const nowStr = new Date().toLocaleString('en-KE', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const smsStyleReceipt =
    `${ticketCode} Confirmed. KES ${amount.toLocaleString()} paid to RAPID LOUNGE VOI (Till ${tillInfo.tillNumber} — ${tillInfo.zoneLabel}) ` +
    `for ${unitBooked} on ${nowStr}. Name: ${customerName}. ` +
    `Single-use pass — show QR at gate (30-min arrival grace period).`;

  const whatsappMessage = encodeURIComponent(
    `🎟️ *RAPID LOUNGE VOI - VIP TICKET PASS*\n\n` +
      `Hello *${customerName}*,\nYour VIP Reservation at Rapid Lounge Voi is confirmed!\n\n` +
      `*Pass Code:* ${ticketCode}\n` +
      `*Reserved Unit:* ${unitBooked}\n` +
      `*Amount Paid:* KES ${amount.toLocaleString()}\n` +
      `*Till:* ${tillInfo.tillNumber} (${tillInfo.zoneLabel})\n\n` +
      `Show this QR code or Pass Code at the door for entry. (30-min arrival grace period applies.)`
  );

  const whatsappUrl = `https://wa.me/${formattedPhone}?text=${whatsappMessage}`;

  const copyText = async (text: string, label: 'code' | 'receipt') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedLabel(label);
      setTimeout(() => setCopiedLabel(null), 2000);
    } catch {
      // Fallback ignored on restricted webviews
    }
  };

  const handleManualVerify = async () => {
    const code = manualCode.trim().toUpperCase();
    if (code.length < 6) {
      setManualFeedback({
        type: 'err',
        text: 'Enter a valid M-Pesa / Airtel transaction code (min 6 chars).',
      });
      return;
    }

    setVerifying(true);
    setManualFeedback(null);

    try {
      const res = await fetch(`${API_BASE_URL}/api/orders/manual-till`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          receiptCode: code,
          tableNumber: unitBooked,
          customerName: customerName || 'VIP Guest',
          phone,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setManualFeedback({
          type: 'err',
          text:
            data?.error ||
            'Could not verify automatically. Please show your M-Pesa SMS directly to the manager.',
        });
      } else {
        setManualFeedback({
          type: 'ok',
          text: `Code ${code} logged (Ref: ${data.ticketCode || ticketCode}) — ${tillInfo.verifyInstruction}.`,
        });
        setManualCode('');
      }
    } catch {
      setManualFeedback({
        type: 'err',
        text: 'Server offline. Please show your M-Pesa SMS directly to the manager.',
      });
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/90 backdrop-blur-md z-[120] flex items-center justify-center p-4">
      <div className="bg-zinc-900 border border-zinc-800 rounded-3xl max-w-md w-full p-6 text-center space-y-4 shadow-2xl max-h-[92vh] overflow-y-auto">
        <div className="flex justify-between items-center border-b border-zinc-800 pb-3">
          <h4 className="text-sm font-bold text-white uppercase tracking-wider">
            🎟️ Verified Pass &amp; Receipt
          </h4>
          <button
            onClick={onClose}
            className="w-8 h-8 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-full flex items-center justify-center text-xs transition"
            aria-label="Close pass modal"
          >
            ✕
          </button>
        </div>

        {/* QR Code Block */}
        <div className="bg-zinc-950 border border-zinc-800 p-4 rounded-2xl space-y-3">
          <div className="bg-white p-3 rounded-xl inline-block shadow-inner">
            <QRCodeSVG value={ticketCode} size={136} level="H" />
          </div>

          <div>
            <span className="text-[10px] text-zinc-500 uppercase font-mono">
              Single-Use Pass Code
            </span>
            <p className="text-xl font-black text-amber-400 font-mono tracking-widest">
              {ticketCode}
            </p>
            <button
              type="button"
              onClick={() => copyText(ticketCode, 'code')}
              className="mt-1 text-[10px] font-mono font-bold text-zinc-400 hover:text-amber-400 transition"
            >
              {copiedLabel === 'code' ? '✓ Pass Code Copied' : '📋 Copy Pass Code'}
            </button>
          </div>

          <div
            className={`text-[11px] font-mono font-bold px-3 py-1.5 rounded-xl border ${
              secondsLeft === 0
                ? 'bg-red-500/15 border-red-500/40 text-red-300'
                : secondsLeft <= 300
                ? 'bg-amber-500/15 border-amber-500/40 text-amber-300 animate-pulse'
                : 'bg-zinc-900 border-zinc-800 text-zinc-300'
            }`}
          >
            {secondsLeft === 0
              ? '⏰ Grace period elapsed — contact manager to keep table held'
              : `⏱ Arrival Hold Window: ${formatCountdown(secondsLeft)}`}
          </div>
        </div>

        {/* Free In-App M-Pesa-Style Confirmation Card (Zero Bulk SMS Cost) */}
        <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-2xl p-3.5 text-left space-y-2">
          <div className="flex justify-between items-center">
            <span className="text-[10px] font-mono font-bold uppercase text-emerald-400">
              Instant E-Receipt (No SMS Fee)
            </span>
            <button
              type="button"
              onClick={() => copyText(smsStyleReceipt, 'receipt')}
              className="text-[10px] font-mono font-bold text-emerald-300 hover:text-white transition"
            >
              {copiedLabel === 'receipt' ? '✓ Copied' : 'Copy'}
            </button>
          </div>
          <p className="text-[11px] font-mono text-zinc-200 leading-relaxed">{smsStyleReceipt}</p>
        </div>

        {/* Action Buttons */}
        <div className="space-y-2">
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full bg-emerald-500 hover:bg-emerald-600 text-black font-bold py-3 rounded-xl text-xs transition flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20"
          >
            <span>💬</span> Send Ticket via WhatsApp ({phone})
          </a>

          <button
            type="button"
            onClick={() => setShowManualGuide(!showManualGuide)}
            className="w-full bg-zinc-800 hover:bg-zinc-700 text-amber-400 font-bold py-2.5 rounded-xl text-xs transition border border-zinc-700"
          >
            {showManualGuide
              ? 'Hide Manual Payment Instructions'
              : '📲 Alternative / Manual Payment Instructions'}
          </button>
        </div>

        {/* Manual Payment Guide (M-Pesa / Airtel / Kabambe Fallback) */}
        {showManualGuide && (
          <div className="bg-zinc-950 border border-amber-500/30 p-4 rounded-2xl text-left text-xs space-y-3">
            <h5 className="font-bold text-amber-400 uppercase text-[11px]">
              Manual Buy Goods / Till Instructions ({tillInfo.zoneLabel})
            </h5>
            <ol className="list-decimal list-inside text-zinc-300 space-y-1 text-[11px] font-mono">
              <li>Go to M-Pesa or Airtel Money on your phone.</li>
              <li>
                Select <strong>Lipa na M-Pesa</strong> → <strong>Buy Goods and Services</strong>.
              </li>
              <li>
                Enter Till Number: <strong className="text-amber-400">{tillInfo.tillNumber}</strong> (Rapid Lounge Voi).
              </li>
              <li>
                Enter Amount: <strong className="text-white">KES {amount.toLocaleString()}</strong>.
              </li>
              <li>Enter your PIN and complete transaction.</li>
            </ol>

            <div className="pt-2 border-t border-zinc-800 space-y-2">
              <label className="text-[10px] text-zinc-400 font-medium block">
                Enter M-Pesa / Airtel Transaction Code:
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="e.g. SJK829104"
                  value={manualCode}
                  onChange={(e) => setManualCode(e.target.value)}
                  className="flex-1 bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-amber-500 font-mono uppercase"
                />
                <button
                  type="button"
                  disabled={verifying}
                  onClick={handleManualVerify}
                  className="bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-black font-bold px-3 py-1.5 rounded-xl text-xs"
                >
                  {verifying ? 'Saving...' : 'Verify'}
                </button>
              </div>
              {manualFeedback && (
                <p
                  className={`text-[10px] font-bold ${
                    manualFeedback.type === 'ok' ? 'text-emerald-400' : 'text-red-400'
                  }`}
                >
                  {manualFeedback.text}
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};