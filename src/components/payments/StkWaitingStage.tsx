import React, { useState } from 'react';
import { classifyStkError } from './stkErrorClassifier';
import { StkMascotScene } from './StkMascotScene';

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
  const errorMeta = classifyStkError(resultDesc);

  const headline =
    status === 'success'
      ? 'Payment Confirmed!'
      : status === 'failed'
      ? errorMeta.title
      : 'Approve the M-Pesa PIN on your phone';

  const helperLine =
    status === 'success'
      ? 'Boom! Payment cleared — preparing your pass.'
      : status === 'failed'
      ? errorMeta.hint
      : isUrgent
      ? 'Screen asleep? Wake it up & enter your M-Pesa PIN.'
      : mode === 'buddies'
      ? 'Babu & Kofi say: check your pocket — did it buzz?'
      : mode === 'shapeshift'
      ? 'Charging your Sherehe Coin into a verified lounge pass...'
      : 'Catch the prompt on your phone & pop in your PIN!';

  return (
    <div
      className={`w-full rounded-2xl bg-zinc-950 border p-4 space-y-3 text-center select-none ${
        status === 'failed' ? errorMeta.borderClass : 'border-zinc-800/90'
      }`}
    >
      <style>{`
        @keyframes rl-zip { 0%,100% { transform: translateX(-28px) scale(0.95); } 50% { transform: translateX(28px) scale(1.08); } }
        @keyframes rl-bob { 0%,100% { transform: translateY(0px); } 50% { transform: translateY(-6px); } }
        @keyframes rl-jump { 0%,100% { transform: translateY(0px); } 50% { transform: translateY(-10px); } }
        @keyframes rl-shrug { 0%,100% { transform: translateY(0px) rotate(0deg); } 50% { transform: translateY(-4px) rotate(-6deg); } }
        @keyframes rl-shake { 0%,100% { transform: rotate(-4deg); } 50% { transform: rotate(4deg); } }
        @keyframes rl-blink { 0%,100% { opacity: 1; } 50% { opacity: 0.45; } }
        @keyframes rl-orbit { 0% { transform: rotate(0deg) translateX(34px) rotate(0deg); } 100% { transform: rotate(360deg) translateX(34px) rotate(-360deg); } }
        @keyframes rl-pop { 0% { transform: scale(0.6); opacity: 0.4; } 60% { transform: scale(1.16); opacity: 1; } 100% { transform: scale(1); opacity: 1; } }
        @media (prefers-reduced-motion: reduce) {
          .rl-anim { animation: none !important; }
        }
      `}</style>

      <div className="relative h-40 rounded-xl bg-gradient-to-b from-zinc-900/90 to-zinc-950 border border-zinc-800/70 flex items-center justify-center overflow-hidden">
        <div
          className={`absolute w-36 h-36 rounded-full blur-2xl opacity-25 ${
            status === 'success'
              ? 'bg-emerald-500'
              : status === 'failed'
              ? errorMeta.glowClass
              : isUrgent
              ? 'bg-amber-500'
              : 'bg-emerald-500'
          }`}
        />

        <StkMascotScene
          status={status}
          mode={mode}
          isUrgent={isUrgent}
          speed={speed}
          errorKind={errorMeta.kind}
        />
      </div>

      <div className="space-y-1">
        <h4 className="text-sm sm:text-base font-extrabold text-white">{headline}</h4>
        <p className={`text-[11px] font-medium ${isUrgent ? 'text-amber-400' : 'text-zinc-400'}`}>
          {helperLine}
        </p>
        <p className="text-[11px] font-mono text-zinc-300">
          KES {amount.toLocaleString()} • Till <span className="text-emerald-400 font-bold">{tillNumber}</span>
          {status === 'waiting' && (
            <>
              {' '}• <span className={isUrgent ? 'text-amber-400 font-bold' : ''}>{clampedLeft}s left</span>
            </>
          )}
        </p>
      </div>

      {status === 'waiting' && (
        <>
          <div className="w-full h-2 bg-zinc-900 rounded-full overflow-hidden border border-zinc-800">
            <div
              className="h-full transition-all duration-500 rounded-full bg-gradient-to-r from-emerald-500 to-amber-500"
              style={{ width: `${pct}%` }}
            />
          </div>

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
        </>
      )}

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