import React from 'react';

interface AiComposerProps {
  input: string;
  setInput: React.Dispatch<React.SetStateAction<string>>;
  imageData: { base64: string; mimeType: string } | null;
  onClearImage: () => void;
  onPickImage: (e: React.ChangeEvent<HTMLInputElement>) => void;
  editingMsgId: string | null;
  onCancelEdit: () => void;
  listening: boolean;
  onToggleVoice: () => void;
  loading: boolean;
  onSubmit: (e?: React.FormEvent) => void;
}

export const AiComposer: React.FC<AiComposerProps> = ({
  input,
  setInput,
  imageData,
  onClearImage,
  onPickImage,
  editingMsgId,
  onCancelEdit,
  listening,
  onToggleVoice,
  loading,
  onSubmit,
}) => (
  <form onSubmit={onSubmit} className="p-2.5 bg-zinc-900 border-t border-zinc-800 space-y-1.5">
    {editingMsgId && (
      <div className="flex justify-between items-center text-[10px] text-amber-400 px-1">
        <span>Editing message (replaces old reply)</span>
        <button type="button" onClick={onCancelEdit} className="underline text-zinc-400">
          Cancel
        </button>
      </div>
    )}
    {imageData && (
      <div className="flex items-center gap-2 px-1">
        <img src={imageData.base64} alt="Preview" className="w-8 h-8 rounded object-cover" />
        <span className="text-[10px] text-zinc-400 flex-1 truncate">Photo attached</span>
        <button type="button" onClick={onClearImage} className="text-xs text-red-400">
          ✕
        </button>
      </div>
    )}
    <div className="flex items-center gap-1.5">
      <label
        className="p-2 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-300 hover:border-amber-500 cursor-pointer text-xs"
        title="Upload photo (max 2MB)"
      >
        📎
        <input type="file" accept="image/*" className="hidden" onChange={onPickImage} />
      </label>
      <button
        type="button"
        onClick={onToggleVoice}
        className={`p-2 rounded-xl border text-xs ${
          listening
            ? 'bg-red-500/20 border-red-500 text-red-400 animate-pulse'
            : 'bg-zinc-950 border-zinc-800 text-zinc-300 hover:border-amber-500'
        }`}
        title="Voice input"
      >
        🎤
      </button>
      <input
        type="text"
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            if (!loading && (input.trim() || imageData)) onSubmit();
          }
        }}
        placeholder="Ask Rapid AI in any language..."
        className="flex-1 min-w-0 bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
      />
      <button
        type="submit"
        disabled={loading}
        className="px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-black font-black text-xs disabled:opacity-50"
        title="Send message"
      >
        ➤
      </button>
    </div>
  </form>
);