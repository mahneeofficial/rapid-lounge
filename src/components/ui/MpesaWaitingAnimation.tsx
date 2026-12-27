import React, { useEffect, useState } from 'react';

interface MpesaWaitingAnimationProps {
  amount?: number;
  tillNumber?: string;
  statusText?: string;
  compact?: boolean;
  timeoutSeconds?: number;
}

const FUN_MESSAGES = [
  'Beaming the M-Pesa prompt straight to your phone...',
  'Our cartoon bartender is polishing your glass...',
  'Ice cubes are doing a happy dance in the shaker...',
  'Check your phone screen & pop in your M-Pesa PIN!',
  'DJ is cueing up the next track while we wait...',
  'Almost locked in — good vibes incoming!',
];

export const MpesaWaitingAnimation: React.FC<MpesaWaitingAnimationProps> = ({
  amount,
  tillNumber = '1815773',
  statusText,
  compact = false,
  timeoutSeconds = 60,
}) => {
  const [msgIndex, setMsgIndex] = useState(0);
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const msgTimer = window.setInterval(() => {
      setMsgIndex((prev) => (prev + 1) % FUN_MESSAGES.length);
    }, 3400);

    const secTimer = window.setInterval(() => {
      setElapsed((prev) => (prev < timeoutSeconds ? prev + 1 : timeoutSeconds));
    }, 1000);

    return () => {
      window.clearInterval(msgTimer);
      window.clearInterval(secTimer);
    };
  }, [timeoutSeconds]);

  const progress = Math.min(100, Math.round((elapsed / timeoutSeconds) * 100));
  const remaining = Math.max(0, timeoutSeconds - elapsed);

  return (
    <div
      className={`rounded-2xl border border-amber-500/30 bg-gradient-to-b from-zinc-900 via-zinc-950 to-zinc-900 text-center overflow-hidden ${
        compact ? 'p-3.5 space-y-2.5' : 'p-6 space-y-4'
      }`}
    >
      <style>{`
        @keyframes rlPhoneWiggle {
          0%, 100% { transform: rotate(-6deg) translateY(0); }
          50% { transform: rotate(6deg) translateY(-4px); }
        }
        @keyframes rlWavePulse {
          0% { opacity: 0; transform: translateX(-2px) scale(0.8); }
          50% { opacity: 1; }
          100% { opacity: 0; transform: translateX(10px) scale(1.2); }
        }
        @keyframes rlGlassBounce {
          0%, 100% { transform: translateY(0) rotate(0deg); }
          50% { transform: translateY(-5px) rotate(4deg); }
        }
        @keyframes rlBubbleUp {
          0% { transform: translateY(0); opacity: 0; }
          30% { opacity: 0.9; }
          100% { transform: translateY(-18px); opacity: 0; }
        }
        @keyframes rlSparkle {
          0%, 100% { opacity: 0.2; transform: scale(0.7); }
          50% { opacity: 1; transform: scale(1.25); }
        }
        .rl-phone { transform-origin: 48px 54px; animation: rlPhoneWiggle 1.2s ease-in-out infinite; }
        .rl-wave-1 { animation: rlWavePulse 1.4s ease-out infinite; }
        .rl-wave-2 { animation: rlWavePulse 1.4s ease-out 0.35s infinite; }
        .rl-wave-3 { animation: rlWavePulse 1.4s ease-out 0.7s infinite; }
        .rl-glass { transform-origin: 152px 58px; animation: rlGlassBounce 1.6s ease-in-out infinite; }
        .rl-bubble-1 { animation: rlBubbleUp 1.8s ease-out infinite; }
        .rl-bubble-2 { animation: rlBubbleUp 1.8s ease-out 0.55s infinite; }
        .rl-bubble-3 { animation: rlBubbleUp 1.8s ease-out 1.1s infinite; }
        .rl-sparkle-1 { transform-origin: 100px 22px; animation: rlSparkle 1.3s ease-in-out infinite; }
        .rl-sparkle-2 { transform-origin: 175px 26px; animation: rlSparkle 1.3s ease-in-out 0.6s infinite; }
      `}</style>

      <div className="flex justify-center">
        <svg
          viewBox="0 0 200 92"
          className={compact ? 'w-44 h-20' : 'w-56 h-24'}
          role="img"
          aria-label="Animated phone sending M-Pesa payment to lounge drink"
        >
          {/* Ambient glow */}
          <ellipse cx="100" cy="78" rx="76" ry="8" fill="#f59e0b" opacity="0.12" />

          {/* Sparkles */}
          <path
            className="rl-sparkle-1"
            d="M100 14 L102 20 L108 22 L102 24 L100 30 L98 24 L92 22 L98 20 Z"
            fill="#fbbf24"
          />
          <path
            className="rl-sparkle-2"
            d="M175 18 L176.5 23 L181.5 24.5 L176.5 26 L175 31 L173.5 26 L168.5 24.5 L173.5 23 Z"
            fill="#34d399"
          />

          {/* Bouncing Cartoon Phone */}
          <g className="rl-phone">
            <rect x="28" y="20" width="38" height="58" rx="8" fill="#18181b" stroke="#22c55e" strokeWidth="2.5" />
            <rect x="33" y="28" width="28" height="36" rx="4" fill="#052e16" />
            {/* Cute eyes & smile on phone screen */}
            <circle cx="41" cy="41" r="2.2" fill="#86efac" />
            <circle cx="53" cy="41" r="2.2" fill="#86efac" />
            <path d="M41 49 Q47 55 53 49" stroke="#86efac" strokeWidth="2" fill="none" strokeLinecap="round" />
            {/* Mini M-Pesa coin badge */}
            <circle cx="47" cy="69" r="3" fill="#22c55e" />
          </g>

          {/* Animated Signal Waves */}
          <path className="rl-wave-1" d="M76 40 Q84 49 76 58" stroke="#22c55e" strokeWidth="3" fill="none" strokeLinecap="round" />
          <path className="rl-wave-2" d="M88 34 Q99 49 88 64" stroke="#f59e0b" strokeWidth="3" fill="none" strokeLinecap="round" />
          <path className="rl-wave-3" d="M101 30 Q114 49 101 68" stroke="#fbbf24" strokeWidth="2.5" fill="none" strokeLinecap="round" />

          {/* Floating Coin */}
          <g className="rl-wave-2">
            <circle cx="106" cy="49" r="8" fill="#f59e0b" stroke="#fef3c7" strokeWidth="1.5" />
            <text x="106" y="52.5" textAnchor="middle" fontSize="8" fontWeight="900" fill="#18181b">
              KSh
            </text>
          </g>

          {/* Happy Clinking Cocktail Glass */}
          <g className="rl-glass">
            {/* Rising bubbles */}
            <circle className="rl-bubble-1" cx="146" cy="34" r="2.5" fill="#fde68a" />
            <circle className="rl-bubble-2" cx="155" cy="32" r="2" fill="#fbbf24" />
            <circle className="rl-bubble-3" cx="161" cy="35" r="2.8" fill="#fde68a" />
            {/* Straw */}
            <line x1="158" y1="16" x2="150" y2="38" stroke="#f87171" strokeWidth="3" strokeLinecap="round" />
            {/* Glass bowl */}
            <path d="M132 32 H172 L156 54 H148 Z" fill="#f59e0b" opacity="0.88" stroke="#fde68a" strokeWidth="2" />
            {/* Stem & base */}
            <line x1="152" y1="54" x2="152" y2="74" stroke="#fde68a" strokeWidth="3" strokeLinecap="round" />
            <line x1="140" y1="74" x2="164" y2="74" stroke="#fde68a" strokeWidth="3.5" strokeLinecap="round" />
            {/* Cute wink face on glass */}
            <circle cx="146" cy="42" r="1.8" fill="#18181b" />
            <path d="M155 42 L159 42" stroke="#18181b" strokeWidth="1.8" strokeLinecap="round" />
            <path d="M148 47 Q152 50 156 47" stroke="#18181b" strokeWidth="1.6" fill="none" strokeLinecap="round" />
          </g>
        </svg>
      </div>

      <div className="space-y-1">
        <p className={`font-extrabold text-white ${compact ? 'text-xs' : 'text-base'}`}>
          {statusText || 'Waiting for your M-Pesa PIN...'}
        </p>
        <p className={`text-amber-300 font-medium transition-all ${compact ? 'text-[11px]' : 'text-xs'}`}>
          {FUN_MESSAGES[msgIndex]}
        </p>
        <p className="text-[10px] font-mono text-zinc-400">
          {amount && amount > 0 ? `KES ${amount.toLocaleString()} • ` : ''}
          Till <span className="text-emerald-400 font-bold">{tillNumber}</span> • {remaining}s left
        </p>
      </div>

      {/* Smooth STK progress bar */}
      <div className="w-full h-1.5 bg-zinc-800 rounded-full overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-emerald-500 via-amber-400 to-amber-500 transition-all duration-1000 ease-linear"
          style={{ width: `${progress}%` }}
        />
      </div>
    </div>
  );
};