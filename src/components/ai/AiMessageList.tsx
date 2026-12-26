import React from 'react';
import { formatDateDivider, formatMsgTime, QUICK_PROMPTS, type AiMessage } from './types';

interface AiMessageListProps {
  messages: AiMessage[];
  loading: boolean;
  scrollRef: React.RefObject<HTMLDivElement | null>;
  onEdit: (msg: AiMessage) => void;
  onSpeak: (text: string) => void;
  onQuickPrompt: (prompt: string) => void;
}

export const AiMessageList: React.FC<AiMessageListProps> = ({
  messages,
  loading,
  scrollRef,
  onEdit,
  onSpeak,
  onQuickPrompt,
}) => (
  <>
    <div
      ref={scrollRef}
      className="flex-1 overflow-y-auto overflow-x-hidden p-3 space-y-2.5 min-w-0"
    >
      {messages.map((m, idx) => {
        const prev = messages[idx - 1];
        const dateLabel = formatDateDivider(m.createdAt);
        const showDate = !prev || formatDateDivider(prev.createdAt) !== dateLabel;
        return (
          <React.Fragment key={m.id}>
            {showDate && (
              <div className="text-center my-1">
                <span className="text-[9px] font-mono px-2.5 py-0.5 rounded-full bg-zinc-900 border border-zinc-800 text-zinc-400">
                  {dateLabel}
                </span>
              </div>
            )}
            <div className={`flex min-w-0 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[85%] min-w-0 rounded-2xl px-3 py-2 text-xs space-y-1 overflow-hidden ${
                  m.role === 'user'
                    ? 'bg-amber-500 text-black rounded-br-sm'
                    : 'bg-zinc-900 border border-zinc-800 text-zinc-100 rounded-bl-sm'
                }`}
              >
                {m.imagePreview && (
                  <img
                    src={m.imagePreview}
                    alt="Uploaded"
                    className="rounded-lg max-h-36 w-full object-cover mb-1"
                  />
                )}
                <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere] leading-relaxed">
                  {m.text}
                </p>
                <div
                  className={`flex items-center justify-end gap-2 text-[9px] font-mono ${
                    m.role === 'user' ? 'text-black/70' : 'text-zinc-500'
                  }`}
                >
                  {m.role === 'user' && (
                    <button
                      type="button"
                      onClick={() => onEdit(m)}
                      className="underline hover:text-black"
                    >
                      Edit
                    </button>
                  )}
                  {m.role === 'assistant' && (
                    <button
                      type="button"
                      onClick={() => onSpeak(m.text)}
                      className="hover:text-amber-400"
                      title="Read aloud"
                    >
                      🔊
                    </button>
                  )}
                  <span>{formatMsgTime(m.createdAt)}</span>
                </div>
              </div>
            </div>
          </React.Fragment>
        );
      })}
      {loading && (
        <p className="text-[10px] text-amber-400 font-mono animate-pulse">
          Rapid AI is thinking...
        </p>
      )}
    </div>

    <div className="px-2.5 py-1.5 flex gap-1.5 overflow-x-auto no-scrollbar border-t border-zinc-900">
      {QUICK_PROMPTS.map((q) => (
        <button
          key={q.label}
          type="button"
          onClick={() => onQuickPrompt(q.prompt)}
          className="shrink-0 whitespace-nowrap text-[10px] font-bold px-2.5 py-1 rounded-full bg-zinc-900 border border-zinc-800 text-zinc-300 hover:border-amber-500 hover:text-amber-400 transition"
        >
          {q.label}
        </button>
      ))}
    </div>
  </>
);