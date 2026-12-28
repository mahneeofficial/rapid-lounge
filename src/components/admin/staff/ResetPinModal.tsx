import React from 'react';
import type { Waiter } from './staffTypes';

interface ResetPinModalProps {
  target: Waiter;
  newPin: string;
  saving: boolean;
  onChangePin: (val: string) => void;
  onCancel: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export const ResetPinModal: React.FC<ResetPinModalProps> = ({
  target,
  newPin,
  saving,
  onChangePin,
  onCancel,
  onSubmit,
}) => {
  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <form
        onSubmit={onSubmit}
        className="w-full max-w-sm bg-zinc-950 border border-zinc-800 rounded-2xl p-5 space-y-4 shadow-2xl"
      >
        <div>
          <h5 className="text-sm font-bold text-white">Reset PIN — {target.name}</h5>
          <p className="text-[11px] text-zinc-400 mt-1">
            Enter a new login PIN (at least 4 digits). Their active session will be logged out.
          </p>
        </div>
        <input
          type="text"
          autoFocus
          placeholder="New PIN (e.g. 4829)"
          value={newPin}
          onChange={(e) => onChangePin(e.target.value)}
          className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-2.5 text-xs text-white font-mono focus:outline-none focus:border-amber-500"
        />
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-3.5 py-2 rounded-xl text-xs font-bold bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || newPin.trim().length < 4}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-600 text-black disabled:opacity-40"
          >
            {saving ? 'Saving...' : 'Save New PIN'}
          </button>
        </div>
      </form>
    </div>
  );
};