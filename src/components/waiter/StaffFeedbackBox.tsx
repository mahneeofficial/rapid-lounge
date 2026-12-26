import React, { useState } from 'react';
import { supabase } from '../../supabaseClient';

interface StaffFeedbackBoxProps {
  username: string;
  badge: string;
  role: string;
}

const CATEGORIES = ['General', 'Equipment / Maintenance', 'Low Stock', 'Customer Issue', 'Payment Issue'];

export const StaffFeedbackBox: React.FC<StaffFeedbackBoxProps> = ({ username, badge, role }) => {
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = message.trim();
    if (!clean) {
      setFeedback({ type: 'err', text: 'Please type a short message for the manager.' });
      return;
    }

    setSending(true);
    setFeedback(null);
    const { error } = await supabase.from('staff_issues').insert([
      {
        staff_name: username,
        staff_badge: badge,
        staff_role: role,
        category,
        message: clean,
        status: 'open',
      },
    ]);
    setSending(false);

    if (error) {
      setFeedback({
        type: 'err',
        text: 'Could not send report. Ask admin to verify the staff_issues table in Supabase.',
      });
      return;
    }

    setMessage('');
    setFeedback({ type: 'ok', text: 'Sent directly to the Manager / Admin.' });
    setTimeout(() => setFeedback(null), 4000);
  };

  return (
    <div className="bg-zinc-900/70 border border-zinc-800 rounded-2xl p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-[10px] font-mono font-bold uppercase text-amber-400">
            Staff Support &amp; Issue Report
          </p>
          <p className="text-[11px] text-zinc-400">
            Report broken equipment, low stock, or shift issues directly to management.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          className="px-3 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-bold text-white shrink-0 transition"
        >
          {open ? 'Hide' : '+ Report Issue'}
        </button>
      </div>

      {open && (
        <form onSubmit={handleSubmit} className="space-y-2.5 pt-2 border-t border-zinc-800">
          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-2.5 py-1 rounded-full text-[10px] font-bold border transition ${
                  category === cat
                    ? 'bg-amber-500 text-black border-amber-500'
                    : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-white'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Describe the issue clearly (e.g. Cooler at Main Bar is warm, ice running low, guest dispute at DJ-04)..."
            className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-amber-500 h-20"
          />

          {feedback && (
            <div
              className={`text-[11px] font-bold p-2.5 rounded-xl border ${
                feedback.type === 'ok'
                  ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-400'
                  : 'bg-red-500/10 border-red-500/40 text-red-400'
              }`}
            >
              {feedback.text}
            </div>
          )}

          <button
            type="submit"
            disabled={sending}
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-black font-extrabold text-xs transition"
          >
            {sending ? 'Sending...' : 'Send to Manager'}
          </button>
        </form>
      )}
    </div>
  );
};