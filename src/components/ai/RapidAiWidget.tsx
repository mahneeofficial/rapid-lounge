import React, { useState, useRef, useEffect } from 'react';
import rapidAiLogo from '../../assets/rapid-ai.webp';
import { AI_POS_STORAGE_KEY } from './types';
import { useRapidAi, type AiLanguage } from './useRapidAi';
import { AiHistoryDrawer } from './AiHistoryDrawer';
import { AiToolsDrawer } from './AiToolsDrawer';
import { AiMessageList } from './AiMessageList';
import { AiComposer } from './AiComposer';

interface RapidAiWidgetProps {
  venuePhone?: string;
}

export const RapidAiWidget: React.FC<RapidAiWidgetProps> = ({
  venuePhone = '254788652156',
}) => {
  const ai = useRapidAi();
  const [open, setOpen] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showTools, setShowTools] = useState(false);
  const [input, setInput] = useState('');
  const [imageData, setImageData] = useState<{ base64: string; mimeType: string } | null>(null);

  // Store dragged position as viewport percentages so zooming (50% / 100% / 150%) keeps it anchored
  const [posPct, setPosPct] = useState<{ xPct: number; yPct: number } | null>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(AI_POS_STORAGE_KEY) || 'null');
      if (saved && typeof saved.xPct === 'number' && typeof saved.yPct === 'number') {
        return saved;
      }
    } catch {
      // Ignore storage errors
    }
    return null;
  });

  const dragRef = useRef<{
    startX: number;
    startY: number;
    origLeft: number;
    origTop: number;
    moved: boolean;
  } | null>(null);
  const btnWrapRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [ai.activeThread.messages, ai.loading, open]);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    const rect = btnWrapRef.current?.getBoundingClientRect();
    if (!rect) return;
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origLeft: rect.left,
      origTop: rect.top,
      moved: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) dragRef.current.moved = true;
    if (!dragRef.current.moved) return;

    const vw = window.innerWidth || 1;
    const vh = window.innerHeight || 1;
    const nextLeft = Math.min(Math.max(8, dragRef.current.origLeft + dx), vw - 72);
    const nextTop = Math.min(Math.max(8, dragRef.current.origTop + dy), vh - 72);
    setPosPct({
      xPct: (nextLeft / vw) * 100,
      yPct: (nextTop / vh) * 100,
    });
  };

  const handlePointerUp = () => {
    if (!dragRef.current) return;
    const wasDrag = dragRef.current.moved;
    dragRef.current = null;
    if (wasDrag && posPct) {
      try {
        localStorage.setItem(AI_POS_STORAGE_KEY, JSON.stringify(posPct));
      } catch {
        // Ignore storage errors
      }
      return;
    }
    setOpen((prev) => !prev);
  };

  const handleImagePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      ai.showNotice('error', 'Image must be under 2MB. Please choose a smaller photo.');
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => {
      setImageData({ base64: reader.result as string, mimeType: file.type || 'image/jpeg' });
    };
    reader.readAsDataURL(file);
  };

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const toSend = input;
    const imgToSend = imageData;
    setInput('');
    setImageData(null);
    await ai.sendMessage(toSend, imgToSend);
  };

  const stylePos = posPct
    ? { left: `${posPct.xPct}vw`, top: `${posPct.yPct}vh`, right: 'auto', bottom: 'auto' }
    : undefined;

  return (
    <>
      {open && (
        <div className="fixed bottom-24 right-4 z-50 w-[calc(100vw-2rem)] max-w-sm h-[72vh] max-h-[580px] bg-zinc-950 border border-zinc-800 rounded-3xl shadow-2xl flex flex-col overflow-hidden">
          <div className="px-3.5 py-2.5 bg-zinc-900 border-b border-zinc-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <img src={rapidAiLogo} alt="Rapid AI" className="w-9 h-9 rounded-full object-cover border border-amber-500/60" />
              <div className="min-w-0">
                <p className="text-xs font-black text-amber-400 truncate">Rapid AI</p>
                <p className="text-[10px] text-emerald-400 font-mono">● Concierge Online</p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <select
                value={ai.chatLang}
                onChange={(e) => ai.setChatLang(e.target.value as AiLanguage)}
                className="bg-zinc-950 border border-zinc-700 text-[10px] text-zinc-200 rounded-lg px-1.5 py-1 font-bold"
                aria-label="AI language"
              >
                <option value="AUTO">AUTO</option>
                <option value="EN">EN</option>
                <option value="SW">SW</option>
                <option value="SHENG">SHENG</option>
                <option value="FR">FR</option>
                <option value="DE">DE</option>
                <option value="ES">ES</option>
                <option value="AR">AR</option>
                <option value="ZH">ZH</option>
              </select>
              <button type="button" onClick={() => { setShowHistory((v) => !v); setShowTools(false); }} className="px-2 py-1 text-[10px] rounded-lg bg-zinc-800 text-zinc-200 hover:bg-zinc-700" title="Chat history">🕘</button>
              <button type="button" onClick={() => { setShowTools((v) => !v); setShowHistory(false); }} className="px-2 py-1 text-[10px] rounded-lg bg-zinc-800 text-zinc-200 hover:bg-zinc-700" title="Tools">🧰</button>
              <button type="button" onClick={() => setOpen(false)} className="px-1.5 py-1 text-zinc-400 hover:text-white text-xs" aria-label="Close Rapid AI">✕</button>
            </div>
          </div>

          {ai.notice && (
            <div className={`px-3 py-2 text-[11px] font-bold border-b text-center ${ai.notice.type === 'error' ? 'bg-red-500/15 text-red-300 border-red-500/40' : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'}`}>
              {ai.notice.text}
            </div>
          )}

          {showHistory ? (
            <AiHistoryDrawer
              threads={ai.threads}
              activeThreadId={ai.activeThreadId}
              onSelect={(id) => { ai.setActiveThreadId(id); setShowHistory(false); }}
              onNewChat={() => { ai.startNewChat(); setShowHistory(false); }}
              onDelete={ai.deleteThread}
              onClearAll={ai.clearAllThreads}
            />
          ) : showTools ? (
            <AiToolsDrawer venuePhone={venuePhone} onNotify={ai.showNotice} />
          ) : (
            <>
              <AiMessageList
                messages={ai.activeThread.messages}
                loading={ai.loading}
                scrollRef={scrollRef}
                onEdit={(m) => { ai.setEditingMsgId(m.id); setInput(m.text); }}
                onSpeak={ai.speakText}
                onQuickPrompt={(p) => ai.sendMessage(p)}
              />
              <AiComposer
                input={input}
                setInput={setInput}
                imageData={imageData}
                onClearImage={() => setImageData(null)}
                onPickImage={handleImagePick}
                editingMsgId={ai.editingMsgId}
                onCancelEdit={() => { ai.setEditingMsgId(null); setInput(''); }}
                listening={ai.listening}
                onToggleVoice={() => ai.toggleVoiceInput((t) => setInput((p) => (p ? `${p} ${t}` : t)))}
                loading={ai.loading}
                onSubmit={handleSend}
              />
            </>
          )}
        </div>
      )}

      <div ref={btnWrapRef} style={stylePos} className="fixed bottom-24 right-4 z-40 touch-none">
        <button
          type="button"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          aria-label="Open Rapid AI Concierge (drag to move)"
          className="w-16 h-16 rounded-full border-2 border-amber-400 shadow-2xl shadow-amber-500/30 overflow-hidden bg-zinc-950 cursor-grab active:cursor-grabbing select-none hover:scale-105 transition"
        >
          <img src={rapidAiLogo} alt="Rapid AI" className="w-full h-full object-cover pointer-events-none" />
        </button>
      </div>
    </>
  );
};