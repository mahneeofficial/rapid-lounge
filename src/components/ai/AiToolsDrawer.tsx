import React, { useState } from 'react';

interface AiToolsDrawerProps {
  venuePhone: string;
  onNotify: (type: 'info' | 'error', text: string) => void;
}

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000';
const EXACT_MAPS_URL = 'https://maps.app.goo.gl/dz4Vodu6qLTf9ga26';

export const AiToolsDrawer: React.FC<AiToolsDrawerProps> = ({
  venuePhone,
  onNotify,
}) => {
  const [splitTotal, setSplitTotal] = useState('');
  const [splitPeople, setSplitPeople] = useState('2');
  const [rating, setRating] = useState<number | null>(null);
  const [feedbackNote, setFeedbackNote] = useState('');
  const [submittingRating, setSubmittingRating] = useState(false);
  const [ratingSubmitted, setRatingSubmitted] = useState(false);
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

  const submitRating = async () => {
    if (!rating || submittingRating || ratingSubmitted) return;
    setSubmittingRating(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/ai-feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rating,
          comment: feedbackNote.trim().slice(0, 300),
          source: 'rapid_ai_drawer',
        }),
      });
      if (!res.ok) throw new Error('Could not submit rating');
      setRatingSubmitted(true);
      setFeedbackNote('');
      onNotify('info', `Asante! Your ${rating}/5 rating was saved.`);
    } catch {
      onNotify('error', 'Could not save rating right now. Please try again later.');
    } finally {
      setSubmittingRating(false);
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

      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-3 space-y-2">
        <p className="font-bold text-amber-400 text-[11px]">⭐ Rate Rapid Lounge</p>
        <div className="flex items-center gap-1.5">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              disabled={ratingSubmitted}
              onClick={() => {
                setRating(n);
                setRatingSubmitted(false);
              }}
              aria-label={`Rate ${n} out of 5`}
              className={`text-base transition ${
                rating && n <= rating ? 'text-amber-400' : 'text-zinc-600'
              }`}
            >
              ★
            </button>
          ))}
          {rating && (
            <span className="text-[10px] text-emerald-400 self-center ml-1">
              {ratingSubmitted ? `Asante! (${rating}/5 saved)` : `${rating}/5`}
            </span>
          )}
        </div>

        {rating && !ratingSubmitted && (
          <div className="space-y-1.5 pt-1">
            <input
              type="text"
              maxLength={300}
              placeholder="Optional note (e.g. Fast service!)"
              value={feedbackNote}
              onChange={(e) => setFeedbackNote(e.target.value)}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-2 py-1.5 text-[11px] text-white"
            />
            <button
              type="button"
              disabled={submittingRating}
              onClick={submitRating}
              className="w-full py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-black font-bold text-[10px] transition"
            >
              {submittingRating ? 'Submitting...' : 'Submit Rating'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};