import React, { useState, useEffect } from 'react';
import { CheckCircle2 } from 'lucide-react';

interface Props {
  ticketCode: string;
  resName: string;
  selectedUnit: string;
  resDate: string;
  resTime: string;
  resGuests: string;
  totalPayable: number;
  onReset: () => void;
}

const formatTime12Hour = (raw: string): string => {
  const clean = String(raw || '').trim();
  if (!clean) return '';
  if (/\b(AM|PM)\b/i.test(clean)) return clean.toUpperCase();
  const match = clean.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return clean;
  let hour = Number(match[1]);
  const minute = match[2];
  if (!Number.isFinite(hour) || hour < 0 || hour > 23) return clean;
  const suffix = hour >= 12 ? 'PM' : 'AM';
  hour = hour % 12 || 12;
  return `${hour}:${minute} ${suffix}`;
};

export const SuccessPass: React.FC<Props> = ({
  ticketCode,
  resName,
  selectedUnit,
  resDate,
  resTime,
  resGuests,
  totalPayable,
  onReset,
}) => {
  const [liveTime, setLiveTime] = useState(new Date().toLocaleTimeString());
  const [isBlurred, setIsBlurred] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => {
      setLiveTime(new Date().toLocaleTimeString());
    }, 1000);

    const handleBlur = () => setIsBlurred(true);
    const handleFocus = () => setIsBlurred(false);
    const handleVisibility = () => setIsBlurred(document.hidden);

    window.addEventListener('blur', handleBlur);
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearInterval(timer);
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  return (
    <div
      className="bg-zinc-900 border border-emerald-500/40 rounded-3xl p-8 text-center space-y-6 shadow-2xl print:hidden select-none"
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="w-16 h-16 bg-emerald-500/10 text-emerald-400 rounded-full flex items-center justify-center mx-auto border border-emerald-500/30">
        <CheckCircle2 className="w-8 h-8" />
      </div>
      <div className="space-y-2">
        <h3 className="text-2xl font-bold text-white">Payment Confirmed &amp; Pass Issued!</h3>
        <p className="text-xs text-zinc-400">
          Show this verified digital pass at Rapid Lounge Voi entrance.
        </p>
      </div>

      <div
        className={`relative overflow-hidden bg-zinc-950 border border-zinc-800 rounded-2xl p-6 max-w-sm mx-auto space-y-3 text-left transition ${
          isBlurred ? 'blur-lg' : ''
        }`}
      >
        {/* Subtle Diagonal Anti-Screenshot Watermark */}
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-[0.06] rotate-[-24deg]">
          <p className="text-2xl font-black tracking-widest text-amber-400 whitespace-nowrap font-mono">
            RAPID VOI • {ticketCode}
          </p>
        </div>

        <div className="relative flex items-center justify-center gap-1.5 text-[10px] font-mono font-bold text-emerald-400 pb-2 border-b border-dashed border-zinc-800">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
          <span>LIVE VERIFIED • {liveTime}</span>
        </div>

        <div className="relative flex justify-between border-b border-zinc-800 pb-3">
          <span className="text-xs text-zinc-500">Digital Pass Code:</span>
          <span className="font-mono text-cyan-300 font-bold">{ticketCode}</span>
        </div>
        <div className="relative flex justify-between text-sm">
          <span className="text-zinc-500">Guest Name:</span>
          <span className="font-semibold">{resName}</span>
        </div>
        <div className="relative flex justify-between text-sm">
          <span className="text-zinc-500">Booked Unit:</span>
          <span className="font-semibold text-amber-400">{selectedUnit}</span>
        </div>
        <div className="relative flex justify-between text-sm">
          <span className="text-zinc-500">Date &amp; Time:</span>
          <span className="font-semibold">
            {resDate} @ {formatTime12Hour(resTime)}
          </span>
        </div>
        <div className="relative flex justify-between text-sm">
          <span className="text-zinc-500">Guests:</span>
          <span className="font-semibold">{resGuests}</span>
        </div>
        <div className="relative flex justify-between text-sm pt-2 border-t border-zinc-800">
          <span className="text-zinc-500">Amount Paid:</span>
          <span className="text-emerald-400 font-bold font-mono">
            KES {totalPayable.toLocaleString()}
          </span>
        </div>
      </div>

      <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-3 max-w-sm mx-auto text-[11px] text-amber-200 font-medium">
        <strong>Security Notice:</strong> This pass code and your M-Pesa receipt are{' '}
        <strong>single-use</strong> and verified directly inside our staff system. Do not share
        screenshots—reused or altered codes are automatically blocked.
      </div>

      <button
        onClick={onReset}
        className="text-xs text-zinc-400 hover:text-amber-400 underline"
      >
        Make Another Booking
      </button>
    </div>
  );
};