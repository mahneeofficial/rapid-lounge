import React, { useState } from 'react';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000').replace(/\/$/, '');

export const DjRequestWidget: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [tableName, setTableName] = useState('');
  const [songOrShoutout, setSongOrShoutout] = useState('');
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !songOrShoutout.trim()) return;
    setSending(true);
    setFeedback(null);

    try {
      const res = await fetch(`${API_BASE_URL}/api/dj/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: customerName.trim(),
          tableName: tableName.trim(),
          songOrShoutout: songOrShoutout.trim(),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) {
        setFeedback({ type: 'err', text: json?.error || 'Could not send request.' });
      } else {
        setFeedback({ type: 'ok', text: 'Sent straight to the DJ booth!' });
        setSongOrShoutout('');
      }
    } catch {
      setFeedback({ type: 'err', text: 'Network error — please try again.' });
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-amber-500/40 text-amber-400 text-xs font-bold transition"
      >
        <span>🎧</span> Request a Song / Shoutout
      </button>

      {open && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-sm bg-zinc-950 border border-zinc-800 rounded-2xl p-5 space-y-3.5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h4 className="text-sm font-bold text-white">🎧 DJ Song Request &amp; Shoutout</h4>
                <p className="text-[11px] text-zinc-400 mt-0.5">
                  Send a song title or birthday shoutout live to the DJ booth.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setFeedback(null);
                }}
                className="text-zinc-500 hover:text-white text-sm"
              >
                ✕
              </button>
            </div>

            <input
              type="text"
              required
              placeholder="Your Name"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
            />
            <input
              type="text"
              placeholder="Table (optional, e.g. MAIN-01)"
              value={tableName}
              onChange={(e) => setTableName(e.target.value)}
              className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
            />
            <textarea
              required
              rows={3}
              maxLength={140}
              placeholder="Song title + artist, or birthday shoutout..."
              value={songOrShoutout}
              onChange={(e) => setSongOrShoutout(e.target.value)}
              className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500 resize-none"
            />

            {feedback && (
              <p
                className={`text-[11px] font-bold text-center ${
                  feedback.type === 'ok' ? 'text-emerald-400' : 'text-red-400'
                }`}
              >
                {feedback.text}
              </p>
            )}

            <button
              type="submit"
              disabled={sending || !customerName.trim() || !songOrShoutout.trim()}
              className="w-full bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-black font-bold py-2.5 rounded-xl text-xs transition"
            >
              {sending ? 'Sending...' : 'Send to DJ Booth'}
            </button>
          </form>
        </div>
      )}
    </>
  );
};