import React from 'react';

interface QrTableBarProps {
  qrTableDetected: string;
  qrSig: string | null;
  callingWaiter: boolean;
  callWaiterMsg: { type: 'ok' | 'err'; text: string } | null;
  onCallWaiter: () => void;
}

export const QrTableBar: React.FC<QrTableBarProps> = ({
  qrTableDetected,
  qrSig,
  callingWaiter,
  callWaiterMsg,
  onCallWaiter,
}) => {
  return (
    <div className="space-y-2">
      <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-[11px] font-mono">
        <div className="min-w-0">
          <span className="text-emerald-400 font-bold block truncate">
            QR Table: {qrTableDetected}
          </span>
          <span className="text-emerald-300/80 text-[10px]">
            {qrSig ? 'Verified table link' : 'Auto-filled'}
          </span>
        </div>
        {qrSig && (
          <button
            type="button"
            onClick={onCallWaiter}
            disabled={callingWaiter}
            className="shrink-0 bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-black font-bold px-3 py-1.5 rounded-lg text-[10px] transition"
          >
            {callingWaiter ? 'Calling...' : 'Call Waiter'}
          </button>
        )}
      </div>

      {callWaiterMsg && (
        <div
          className={`text-[11px] font-bold px-3 py-2 rounded-xl border ${
            callWaiterMsg.type === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-400'
              : 'bg-red-500/10 border-red-500/40 text-red-400'
          }`}
        >
          {callWaiterMsg.text}
        </div>
      )}
    </div>
  );
};