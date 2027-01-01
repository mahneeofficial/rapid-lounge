import React, { useState } from 'react';

export type StkStageStatus = 'waiting' | 'success' | 'failed';
export type StkComedyMode = 'chase' | 'buddies' | 'shapeshift';

interface StkWaitingStageProps {
  amount: number;
  tillNumber: string;
  secondsLeft: number;
  totalSeconds?: number;
  elapsedSeconds?: number;
  status?: StkStageStatus;
  resultDesc?: string;
  onResendStk?: () => void;
  onSwitchToManualTill?: () => void;
  onTryAgain?: () => void;
}

export const StkWaitingStage: React.FC<StkWaitingStageProps> = ({
  amount,
  tillNumber,
  secondsLeft,
  totalSeconds = 60,
  elapsedSeconds,
  status = 'waiting',
  resultDesc,
  onResendStk,
  onSwitchToManualTill,
  onTryAgain,
}) => {
  const [mode, setMode] = useState<StkComedyMode>('chase');
  const clampedLeft = Math.max(0, secondsLeft);
  const pct = Math.min(100, Math.max(0, (clampedLeft / Math.max(1, totalSeconds)) * 100));
  const isUrgent = status === 'waiting' && clampedLeft <= 15;
  const elapsed = elapsedSeconds ?? Math.max(0, totalSeconds - clampedLeft);
  const showRecovery = status === 'waiting' && elapsed >= 12 && (onResendStk || onSwitchToManualTill);
  const speed = isUrgent ? '0.68s' : '1.1s';

  const helperLine =
    status === 'success'
      ? 'Boom! Payment cleared — preparing your pass.'
      : status === 'failed'
      ? resultDesc || 'Prompt timed out or was cancelled.'
      : isUrgent
      ? 'Screen asleep? Wake it up & enter your M-Pesa PIN.'
      : mode === 'buddies'
      ? 'Babu & Kofi say: check your pocket — did it buzz?'
      : mode === 'shapeshift'
      ? 'Charging your Sherehe Coin into a verified lounge pass...'
      : 'Catch the prompt on your phone & pop in your PIN!';

  return (
    <div className="w-full rounded-2xl bg-zinc-950 border border-zinc-800/90 p-4 space-y-3 text-center select-none">
      <style>{`
        @keyframes rl-zip { 0%,100% { transform: translateX(-28px) scale(0.95); } 50% { transform: translateX(28px) scale(1.08); } }
        @keyframes rl-bob { 0%,100% { transform: translateY(0px); } 50% { transform: translateY(-6px); } }
        @keyframes rl-shake { 0%,100% { transform: rotate(-4deg); } 50% { transform: rotate(4deg); } }
        @keyframes rl-orbit { 0% { transform: rotate(0deg) translateX(34px) rotate(0deg); } 100% { transform: rotate(360deg) translateX(34px) rotate(-360deg); } }
        @keyframes rl-pop { 0% { transform: scale(0.6); opacity: 0.4; } 60% { transform: scale(1.16); opacity: 1; } 100% { transform: scale(1); opacity: 1; } }
        @media (prefers-reduced-motion: reduce) {
          .rl-anim { animation: none !important; }
        }
      `}</style>

      {/* Visual Stage (~45-50% modal focus) */}
      <div className="relative h-40 rounded-xl bg-gradient-to-b from-zinc-900/90 to-zinc-950 border border-zinc-800/70 flex items-center justify-center overflow-hidden">
        {/* Soft lounge glow */}
        <div
          className={`absolute w-36 h-36 rounded-full blur-2xl opacity-25 ${
            status === 'success'
              ? 'bg-emerald-500'
              : status === 'failed'
              ? 'bg-amber-600'
              : isUrgent
              ? 'bg-amber-500'
              : 'bg-emerald-500'
          }`}
        />

        {status === 'success' ? (
          <svg
            viewBox="0 0 240 120"
            className="w-56 h-28 relative z-10 rl-anim"
            style={{ animation: 'rl-pop 0.65s ease-out forwards' }}
          >
            {/* Celebratory burst */}
            <circle cx="120" cy="60" r="34" fill="#10b981" fillOpacity="0.2" stroke="#10b981" strokeWidth="3" />
            <path d="M104 60 L115 71 L138 47" fill="none" stroke="#10b981" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
            {/* Babu high-five left */}
            <circle cx="54" cy="62" r="14" fill="#f59e0b" />
            <circle cx="50" cy="59" r="2" fill="#09090b" />
            <circle cx="58" cy="59" r="2" fill="#09090b" />
            <path d="M48 66 Q54 71 60 66" fill="none" stroke="#09090b" strokeWidth="2" strokeLinecap="round" />
            {/* Kofi high-five right */}
            <circle cx="186" cy="62" r="14" fill="#10b981" />
            <circle cx="182" cy="59" r="2" fill="#09090b" />
            <circle cx="190" cy="59" r="2" fill="#09090b" />
            <path d="M180 66 Q186 71 192 66" fill="none" stroke="#09090b" strokeWidth="2" strokeLinecap="round" />
          </svg>
        ) : status === 'failed' ? (
          <svg viewBox="0 0 240 120" className="w-56 h-28 relative z-10">
            <rect x="98" y="34" width="44" height="58" rx="8" fill="#18181b" stroke="#f59e0b" strokeWidth="2.5" />
            <line x1="112" y1="54" x2="128" y2="70" stroke="#f59e0b" strokeWidth="3" strokeLinecap="round" />
            <line x1="128" y1="54" x2="112" y2="70" stroke="#f59e0b" strokeWidth="3" strokeLinecap="round" />
            {/* Babu shrug */}
            <circle cx="58" cy="64" r="14" fill="#f59e0b" opacity="0.85" />
            <circle cx="54" cy="61" r="2" fill="#09090b" />
            <circle cx="62" cy="61" r="2" fill="#09090b" />
            <line x1="52" y1="69" x2="64" y2="69" stroke="#09090b" strokeWidth="2" strokeLinecap="round" />
            {/* Kofi sympathetic */}
            <circle cx="182" cy="64" r="14" fill="#10b981" opacity="0.7" />
            <circle cx="178" cy="61" r="2" fill="#09090b" />
            <circle cx="186" cy="61" r="2" fill="#09090b" />
            <path d="M176 70 Q182 65 188 70" fill="none" stroke="#09090b" strokeWidth="2" strokeLinecap="round" />
          </svg>
        ) : (
          <svg viewBox="0 0 260 130" className="w-64 h-32 relative z-10">
            {/* Babu (Hyper host mascot) */}
            <g className="rl-anim" style={{ animation: `rl-bob ${speed} ease-in-out infinite` }}>
              <circle cx="48" cy="66" r="16" fill="#f59e0b" />
              <circle cx="43" cy="62" r="2.2" fill="#09090b" />
              <circle cx="53" cy="62" r="2.2" fill="#09090b" />
              <path d="M41 70 Q48 76 55 70" fill="none" stroke="#09090b" strokeWidth="2.2" strokeLinecap="round" />
              {mode === 'chase' && (
                <g transform="translate(64,44)">
                  <rect x="0" y="0" width="24" height="14" rx="4" fill="#10b981" />
                  <text x="12" y="10" textAnchor="middle" fontSize="7" fontWeight="900" fill="#09090b">
                    PIN!
                  </text>
                </g>
              )}
              <text x="48" y="96" textAnchor="middle" fontSize="8" fill="#a1a1aa" fontFamily="monospace">
                Babu
              </text>
            </g>

            {/* Center Phone */}
            <g
              className="rl-anim"
              style={{
                transformOrigin: '130px 64px',
                animation: mode === 'buddies' ? `rl-shake ${speed} ease-in-out infinite` : undefined,
              }}
            >
              <rect x="108" y="30" width="44" height="68" rx="9" fill="#09090b" stroke="#10b981" strokeWidth="3" />
              <circle cx="130" cy="87" r="3" fill="#10b981" />
              <circle cx="122" cy="56" r="2.4" fill="#10b981" />
              <circle cx="138" cy="56" r="2.4" fill="#10b981" />
              <path d="M121 66 Q130 74 139 66" fill="none" stroke="#10b981" strokeWidth="2.4" strokeLinecap="round" />
            </g>

            {/* Sherehe Coin */}
            <g
              className="rl-anim"
              style={{
                transformOrigin: '130px 64px',
                animation:
                  mode === 'shapeshift'
                    ? `rl-orbit ${speed} linear infinite`
                    : `rl-zip ${speed} ease-in-out infinite`,
              }}
            >
              <circle cx="130" cy="64" r="10" fill="#f59e0b" stroke="#fef3c7" strokeWidth="1.5" />
              <text x="130" y="67" textAnchor="middle" fontSize="6.5" fontWeight="900" fill="#09090b">
                KSh
              </text>
            </g>

            {/* Kofi (Chill buddy mascot) */}
            <g className="rl-anim" style={{ animation: `rl-bob ${speed} ease-in-out infinite 0.25s` }}>
              <circle cx="212" cy="66" r="16" fill="#10b981" />
              <circle cx="207" cy="62" r="2.2" fill="#09090b" />
              <circle cx="217" cy="62" r="2.2" fill="#09090b" />
              <path d="M206 71 Q212 69 218 71" fill="none" stroke="#09090b" strokeWidth="2.2" strokeLinecap="round" />
              <text x="212" y="96" textAnchor="middle" fontSize="8" fill="#a1a1aa" fontFamily="monospace">
                Kofi
              </text>
            </g>

            {/* Urgent sweat drop */}
            {isUrgent && <circle cx="156" cy="36" r="4" fill="#f59e0b" opacity="0.9" />}
          </svg>
        )}
      </div>

      {/* Headline + Compact Metadata */}
      <div className="space-y-1">
        <h4 className="text-sm sm:text-base font-extrabold text-white">
          {status === 'success'
            ? 'Payment Confirmed!'
            : status === 'failed'
            ? 'Payment Not Completed'
            : 'Approve the M-Pesa PIN on your phone'}
        </h4>
        <p className={`text-[11px] font-medium ${isUrgent ? 'text-amber-400' : 'text-zinc-400'}`}>
          {helperLine}
        </p>
        <p className="text-[11px] font-mono text-zinc-300">
          KES {amount.toLocaleString()} • Till <span className="text-emerald-400 font-bold">{tillNumber}</span> •{' '}
          <span className={isUrgent ? 'text-amber-400 font-bold' : ''}>{clampedLeft}s left</span>
        </p>
      </div>

      {/* Progress Bar */}
      {status === 'waiting' && (
        <div className="w-full h-2 bg-zinc-900 rounded-full overflow-hidden border border-zinc-800">
          <div
            className="h-full transition-all duration-500 rounded-full bg-gradient-to-r from-emerald-500 to-amber-500"
            style={{ width: `${pct}%` }}
          />
        </div>
      )}

      {/* Subtle Comedy Mode Switcher */}
      {status === 'waiting' && (
        <div className="flex justify-center gap-1.5 pt-0.5">
          {(['chase', 'buddies', 'shapeshift'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`px-2.5 py-1 rounded-full text-[10px] font-mono font-bold capitalize border transition ${
                mode === m
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/50'
                  : 'bg-zinc-900 text-zinc-500 border-zinc-800 hover:text-zinc-300'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      )}

      {/* Inline Recovery Beat (~12s elapsed) */}
      {showRecovery && (
        <div className="flex flex-wrap justify-center gap-2 pt-1 border-t border-zinc-800/80">
          {onResendStk && (
            <button
              type="button"
              onClick={onResendStk}
              className="px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 text-[10px] font-bold"
            >
              Resend STK Prompt
            </button>
          )}
          {onSwitchToManualTill && (
            <button
              type="button"
              onClick={onSwitchToManualTill}
              className="px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 text-[10px] font-bold"
            >
              Paid on Till? Enter Code
            </button>
          )}
        </div>
      )}

      {/* Failed Recovery Actions */}
      {status === 'failed' && (
        <div className="flex flex-wrap justify-center gap-2 pt-1">
          {onTryAgain && (
            <button
              type="button"
              onClick={onTryAgain}
              className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-extrabold"
            >
              Try STK Again
            </button>
          )}
          {onSwitchToManualTill && (
            <button
              type="button"
              onClick={onSwitchToManualTill}
              className="px-3.5 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-100 text-xs font-bold"
            >
              Switch to Cash / Manual Till
            </button>
          )}
        </div>
      )}
    </div>
  );
};