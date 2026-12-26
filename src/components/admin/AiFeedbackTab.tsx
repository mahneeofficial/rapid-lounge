import React, { useEffect, useState, useCallback } from 'react';

interface AiFeedbackRow {
  id: number;
  rating: number;
  comment: string | null;
  source: string;
  created_at: string;
}

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000';

const formatCreatedAt = (iso: string): string => {
  try {
    return new Date(iso).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return '';
  }
};

export const AiFeedbackTab: React.FC = () => {
  const [rows, setRows] = useState<AiFeedbackRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadFeedback = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/ai-feedback`, {
        credentials: 'include',
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json?.error || 'Could not load AI feedback.');
      } else {
        setRows(Array.isArray(json?.data) ? json.data : []);
      }
    } catch {
      setError('Server offline while loading AI feedback.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadFeedback();
  }, [loadFeedback]);

  const averageRating =
    rows.length > 0
      ? (rows.reduce((sum, r) => sum + Number(r.rating || 0), 0) / rows.length).toFixed(1)
      : '—';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-zinc-950/80 border border-zinc-800 p-5 rounded-3xl">
        <div>
          <span className="text-[10px] text-amber-400 font-mono font-bold uppercase tracking-wider">
            Rapid AI Concierge
          </span>
          <h3 className="text-xl font-serif font-black text-white">GUEST AI RATINGS &amp; FEEDBACK</h3>
          <p className="text-xs text-zinc-400">
            Track guest satisfaction from the Rapid AI drawer.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl px-4 py-2 text-center">
            <p className="text-[10px] text-zinc-500 font-mono uppercase">Avg Rating</p>
            <p className="text-lg font-black text-amber-400 font-mono">⭐ {averageRating}</p>
          </div>
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl px-4 py-2 text-center">
            <p className="text-[10px] text-zinc-500 font-mono uppercase">Total</p>
            <p className="text-lg font-black text-white font-mono">{rows.length}</p>
          </div>
          <button
            type="button"
            onClick={loadFeedback}
            className="px-3.5 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-bold text-zinc-200 transition"
          >
            ↻ Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-red-500/10 border border-red-500/40 text-red-400 text-xs font-bold p-3.5 rounded-2xl">
          {error}
        </div>
      )}

      {loading ? (
        <div className="p-10 text-center text-xs text-zinc-500 font-mono">
          Loading AI feedback...
        </div>
      ) : rows.length === 0 ? (
        <div className="p-10 bg-zinc-950/60 border border-zinc-800 rounded-3xl text-center text-xs text-zinc-500 font-mono">
          No guest AI ratings submitted yet.
        </div>
      ) : (
        <div className="space-y-3">
          {rows.map((r) => (
            <div
              key={r.id}
              className="bg-zinc-900/80 border border-zinc-800 rounded-2xl p-4 flex flex-col sm:flex-row justify-between gap-2"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-amber-400 font-mono font-bold text-xs">
                    {'★'.repeat(Math.max(1, Math.min(5, r.rating)))}
                    <span className="text-zinc-600">
                      {'★'.repeat(Math.max(0, 5 - r.rating))}
                    </span>
                  </span>
                  <span className="text-[10px] font-mono text-zinc-500 bg-zinc-950 border border-zinc-800 px-2 py-0.5 rounded-md">
                    {r.source}
                  </span>
                </div>
                <p className="text-xs text-zinc-200">
                  {r.comment || <span className="text-zinc-500 italic">No comment left</span>}
                </p>
              </div>
              <span className="text-[10px] font-mono text-zinc-500 shrink-0">
                {formatCreatedAt(r.created_at)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};