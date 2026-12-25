import React, { useState } from 'react';

interface AiToolsDrawerProps {
  venuePhone: string;
  onNotify: (type: 'info' | 'error', text: string) => void;
}

const EXACT_MAPS_URL =
  'https://www.google.com/maps/search/?api=1&query=-3.399538,38.5155308';

export const AiToolsDrawer: React.FC<AiToolsDrawerProps> = ({
  venuePhone,
  onNotify,
}) => {
  const [splitTotal, setSplitTotal] = useState('');
  const [splitPeople, setSplitPeople] = useState('2');
  const [rating, setRating] = useState<number | null>(null);
  const [copiedTill, setCopiedTill] = useState(false);

  const perPerson =
    Number(splitTotal) > 0 && Number(splitPeople) > 0
      ? Math.ceil(Number(splitTotal) / Number(splitPeople))
      : 0;

  const waEscapeUrl = `https://wa.me/${venuePhone.replace(/\D/g, '')}?text=${encodeURIComponent(
    'Hello Rapid Lounge Voi! I was chatting with Rapid AI and would like to speak with staff.'
  )}`;

  const copyTill = async () => {
    try {
      await navigator.clipboard.writeText('1815773');
      setCopiedTill(true);
      onNotify('info', 'Till 1815773 copied to clipboard!');
      setTimeout(() => setCopiedTill(false), 1800);
    } catch {
      onNotify('error', 'Could not copy automatically. Till: 1815773');
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-3.5 space-y-3 text-xs">
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-3 space-y-2">
        <p className="font-bold text-amber-400 text-[11px]">💳 M-Pesa Till Number</p>
        <div className="flex items-center justify-between">
          <span className="font-mono text-base font-black text-white">1815773</span>
          <button
            type="button"
            onClick={copyTill}
            className="px-2.5 py-1 rounded-lg bg-amber-500 text-black font-bold text-[10px]"
          >
            {copiedTill ? 'Copied!' : 'Copy Till'}
          </button>
        </div>
      </div>

      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-3 space-y-2">
        <p className="font-bold text-amber-400 text-[11px]">🧮 Split-Bill Calculator</p>
        <div className="grid grid-cols-2 gap-2">
          <input
            type="number"
            placeholder="Total KES"
            value={splitTotal}
            onChange={(e) => setSplitTotal(e.target.value)}
            className="bg-zinc-950 border border-zinc-800 rounded-lg px-2 py-1.5 text-xs text-white"
          />
          <input
            type="number"
            min="1"
            placeholder="Friends"
            value={splitPeople}
            onChange={(e) => setSplitPeople(e.target.value)}
            className="bg-zinc-950 border border-zinc-800 rounded-lg px-2 py-1.5 text-xs text-white"
          />
        </div>
        {perPerson > 0 && (
          <p className="text-[11px] font-mono text-emerald-400 font-bold">
            Each pays: KES {perPerson.toLocaleString()}
          </p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <a
          href={EXACT_MAPS_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="text-center py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-200 font-bold text-[11px]"
        >
          📍 Rapid Lounge Pin
        </a>
        <a
          href={waEscapeUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="text-center py-2.5 rounded-xl bg-emerald-500 text-black font-bold text-[11px]"
        >
          💬 Human Staff
        </a>
      </div>

      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-3 space-y-1.5">
        <p className="font-bold text-amber-400 text-[11px]">⭐ Rate Rapid Lounge</p>
        <div className="flex gap-1.5">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setRating(n)}
              className={`text-base ${
                rating && n <= rating ? 'text-amber-400' : 'text-zinc-600'
              }`}
            >
              ★
            </button>
          ))}
          {rating && (
            <span className="text-[10px] text-emerald-400 self-center ml-1">
              Asante! ({rating}/5)
            </span>
          )}
        </div>
      </div>
    </div>
  );
};