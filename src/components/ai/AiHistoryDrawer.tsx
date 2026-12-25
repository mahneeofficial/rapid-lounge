import React from 'react';
import { formatDateDivider, formatMsgTime, type AiThread } from './types';

interface AiHistoryDrawerProps {
  threads: AiThread[];
  activeThreadId: string;
  onSelect: (id: string) => void;
  onNewChat: () => void;
  onDelete: (id: string) => void;
  onClearAll: () => void;
}

export const AiHistoryDrawer: React.FC<AiHistoryDrawerProps> = ({
  threads,
  activeThreadId,
  onSelect,
  onNewChat,
  onDelete,
  onClearAll,
}) => (
  <div className="flex-1 overflow-y-auto p-3 space-y-2">
    <div className="flex justify-between items-center pb-1 border-b border-zinc-800">
      <span className="text-[11px] font-bold text-zinc-300">Saved Chats</span>
      <div className="flex gap-1.5">
        <button
          type="button"
          onClick={onNewChat}
          className="text-[10px] bg-amber-500 text-black font-bold px-2 py-1 rounded-lg"
        >
          + New
        </button>
        <button
          type="button"
          onClick={onClearAll}
          className="text-[10px] bg-red-500/20 text-red-400 font-bold px-2 py-1 rounded-lg"
        >
          Clear All
        </button>
      </div>
    </div>

    {threads.map((t) => (
      <div
        key={t.id}
        className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border ${
          t.id === activeThreadId
            ? 'bg-zinc-900 border-amber-500/50'
            : 'bg-zinc-900/40 border-zinc-800'
        }`}
      >
        <button
          type="button"
          onClick={() => onSelect(t.id)}
          className="text-left flex-1 min-w-0"
        >
          <p className="text-xs font-bold text-white truncate">{t.title}</p>
          <p className="text-[10px] text-zinc-500 font-mono">
            {formatDateDivider(t.updatedAt)} • {formatMsgTime(t.updatedAt)}
          </p>
        </button>
        <button
          type="button"
          onClick={() => onDelete(t.id)}
          className="text-zinc-500 hover:text-red-400 text-xs px-1"
          title="Delete chat"
        >
          🗑️
        </button>
      </div>
    ))}
  </div>
);