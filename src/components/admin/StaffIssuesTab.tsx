import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { adminFetchTable, adminUpdate, adminDelete } from '../../utils/adminApi';

interface StaffIssueRow {
  id: number;
  staff_name: string;
  staff_badge?: string;
  staff_role?: string;
  category?: string;
  message: string;
  status: string;
  created_at?: string;
}

type ViewMode = 'staff' | 'calls' | 'feedback' | 'ratings';

const ROLE_LABELS: Record<string, string> = {
  waiter: 'Waiter',
  bartender: 'Bartender',
  chef: 'Kitchen Manager',
  cashier: 'Cashier',
  housekeeping: 'Room Checker',
  bouncer: 'Bouncer / Gate',
  customer: 'Guest',
  guest: 'Guest',
};

const isOpenStatus = (status?: string): boolean =>
  String(status || 'open').toLowerCase().startsWith('open');

const classifyRow = (row: StaffIssueRow): ViewMode => {
  const cat = String(row.category || '').toLowerCase();
  const role = String(row.staff_role || '').toLowerCase();
  if (cat.includes('call waiter')) return 'calls';
  if (cat.includes('app feedback') || String(row.message || '').startsWith('[APP FEEDBACK]')) {
    return 'feedback';
  }
  if (
    role === 'customer' ||
    role === 'guest' ||
    cat.includes('rating') ||
    cat.includes('guest feedback') ||
    cat.includes('service rating')
  ) {
    return 'ratings';
  }
  return 'staff';
};

const extractStarScore = (message: string): number | null => {
  const match = String(message || '').match(/\b([1-5])\s*(?:\/\s*5|stars?|★)/i);
  return match ? Number(match[1]) : null;
};

const formatTime = (iso?: string): string => {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return '';
  }
};

export const StaffIssuesTab: React.FC = () => {
  const [rows, setRows] = useState<StaffIssueRow[]>([]);
  const [viewMode, setViewMode] = useState<ViewMode>('staff');
  const [filter, setFilter] = useState<'open' | 'resolved' | 'all'>('open');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadIssues = useCallback(async () => {
    setLoading(true);
    setMsg(null);
    try {
      const data = await adminFetchTable<StaffIssueRow>('staff_issues', {
        order: 'id.desc',
        limit: 150,
      });
      setRows(data);
    } catch (err: any) {
      setMsg({
        type: 'err',
        text: err?.message || 'Could not load staff issues. Verify the staff_issues table.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadIssues();
  }, [loadIssues]);

  const updateStatus = async (id: number, nextStatus: 'open' | 'resolved') => {
    setBusyId(id);
    setMsg(null);
    try {
      await adminUpdate('staff_issues', id, { status: nextStatus });
      setRows((prev) => prev.map((r) => (r.id === id ? { ...r, status: nextStatus } : r)));
      setMsg({ type: 'ok', text: `Entry #${id} marked as ${nextStatus.toUpperCase()}.` });
    } catch (err: any) {
      setMsg({ type: 'err', text: err?.message || 'Could not update status.' });
    } finally {
      setBusyId(null);
    }
  };

  const deleteIssue = async (id: number) => {
    if (!window.confirm('Delete this report permanently?')) return;
    setBusyId(id);
    try {
      await adminDelete('staff_issues', id);
      setRows((prev) => prev.filter((r) => r.id !== id));
    } catch (err: any) {
      setMsg({ type: 'err', text: err?.message || 'Could not delete report.' });
    } finally {
      setBusyId(null);
    }
  };

  const grouped = useMemo(() => {
    const buckets: Record<ViewMode, StaffIssueRow[]> = {
      staff: [],
      calls: [],
      feedback: [],
      ratings: [],
    };
    let scoreSum = 0;
    let scoreCount = 0;

    rows.forEach((r) => {
      const mode = classifyRow(r);
      buckets[mode].push(r);
      if (mode === 'ratings') {
        const s = extractStarScore(r.message);
        if (s !== null) {
          scoreSum += s;
          scoreCount += 1;
        }
      }
    });

    return {
      ...buckets,
      avgRating: scoreCount > 0 ? (scoreSum / scoreCount).toFixed(1) : null,
    };
  }, [rows]);

  const activeSource = grouped[viewMode];
  const visible = activeSource.filter((r) => {
    const isOpen = isOpenStatus(r.status);
    const statusOk = filter === 'all' ? true : filter === 'open' ? isOpen : !isOpen;
    const roleOk = viewMode !== 'staff' || roleFilter === 'all' ? true : r.staff_role === roleFilter;
    return statusOk && roleOk;
  });

  const openCount = (list: StaffIssueRow[]) => list.filter((r) => isOpenStatus(r.status)).length;

  const meta: Record<ViewMode, { eyebrow: string; title: string; subtitle: string }> = {
    staff: {
      eyebrow: 'Internal Staff Reports',
      title: 'STAFF ISSUES & REPORTS',
      subtitle: 'Issues submitted from Waiter, Bartender, Kitchen Manager, Cashier, Room Checker, and Bouncer portals.',
    },
    calls: {
      eyebrow: 'Live Floor Queue',
      title: 'GUEST TABLE CALLS',
      subtitle: 'In-app "Ring Waiter" requests from tables. Waiters claim these directly in WaiterApp.',
    },
    feedback: {
      eyebrow: 'Tech Team Inbox',
      title: 'BUG REPORTS & SUGGESTIONS',
      subtitle: 'Website bugs and feature ideas sent by guests from the Help button.',
    },
    ratings: {
      eyebrow: 'Customer Experience',
      title: 'GUEST SERVICE RATINGS',
      subtitle: 'Post-order guest ratings and service feedback separated from internal staff reports.',
    },
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-zinc-950/80 border border-zinc-800 p-5 rounded-3xl">
        <div>
          <span className="text-[10px] text-amber-400 font-mono font-bold uppercase tracking-wider">
            {meta[viewMode].eyebrow}
          </span>
          <h3 className="text-xl font-serif font-black text-white">{meta[viewMode].title}</h3>
          <p className="text-xs text-zinc-400">{meta[viewMode].subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap bg-zinc-900 border border-zinc-800 p-1 rounded-xl gap-1">
            {[
              { key: 'staff' as ViewMode, label: `Staff (${openCount(grouped.staff)})` },
              { key: 'calls' as ViewMode, label: `Table Calls (${openCount(grouped.calls)})` },
              { key: 'feedback' as ViewMode, label: `App Bugs (${openCount(grouped.feedback)})` },
              { key: 'ratings' as ViewMode, label: `Ratings (${grouped.ratings.length})` },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setViewMode(tab.key);
                  setFilter(tab.key === 'ratings' ? 'all' : 'open');
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                  viewMode === tab.key ? 'bg-amber-500 text-black' : 'text-zinc-400 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl px-4 py-2 text-center">
            <p className="text-[10px] text-zinc-500 font-mono uppercase">
              {viewMode === 'ratings' ? 'Avg Score' : 'Open'}
            </p>
            <p className="text-sm font-black text-amber-400 font-mono">
              {viewMode === 'ratings'
                ? grouped.avgRating
                  ? `${grouped.avgRating} ★`
                  : `${openCount(grouped.ratings)}`
                : openCount(activeSource)}
            </p>
          </div>

          {viewMode === 'staff' && (
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-xs font-bold text-zinc-200 focus:outline-none focus:border-amber-500"
            >
              <option value="all">All Roles</option>
              <option value="waiter">Waiter</option>
              <option value="bartender">Bartender</option>
              <option value="chef">Kitchen Manager</option>
              <option value="cashier">Cashier</option>
              <option value="housekeeping">Room Checker</option>
              <option value="bouncer">Bouncer / Gate</option>
            </select>
          )}

          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value as 'open' | 'resolved' | 'all')}
            className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-xs font-bold text-zinc-200 focus:outline-none focus:border-amber-500"
          >
            <option value="open">Open Only</option>
            <option value="resolved">Resolved</option>
            <option value="all">All Status</option>
          </select>

          <button
            type="button"
            onClick={loadIssues}
            className="px-3 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-bold text-zinc-200"
          >
            Refresh
          </button>
        </div>
      </div>

      {msg && (
        <div
          className={`text-xs font-bold p-3 rounded-2xl border ${
            msg.type === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-400'
              : 'bg-red-500/10 border-red-500/40 text-red-400'
          }`}
        >
          {msg.text}
        </div>
      )}

      {loading ? (
        <div className="p-10 text-center text-xs text-zinc-500 font-mono">Loading entries...</div>
      ) : visible.length === 0 ? (
        <div className="p-10 bg-zinc-950/60 border border-zinc-800 rounded-3xl text-center text-xs text-zinc-500 font-mono">
          No {filter === 'all' ? '' : `${filter} `}entries found in this tab.
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((item) => {
            const isOpen = isOpenStatus(item.status);
            const rawRole = String(item.staff_role || (viewMode === 'staff' ? 'staff' : 'guest'));
            const roleLabel = ROLE_LABELS[rawRole] || rawRole;
            const stars = viewMode === 'ratings' ? extractStarScore(item.message) : null;

            return (
              <div
                key={item.id}
                className="bg-zinc-900/80 border border-zinc-800 rounded-2xl p-4 flex flex-col md:flex-row md:items-start justify-between gap-3"
              >
                <div className="space-y-1.5 flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/40 text-amber-400 text-[10px] font-mono font-bold uppercase">
                      {roleLabel}
                    </span>
                    {stars !== null && (
                      <span className="px-2 py-0.5 rounded-md bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[10px] font-mono font-bold">
                        {'★'.repeat(stars)}{'☆'.repeat(5 - stars)}
                      </span>
                    )}
                    <span className="px-2 py-0.5 rounded-md bg-zinc-950 border border-zinc-800 text-zinc-300 text-[10px] font-mono">
                      {item.category || 'General'}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase border ${
                        isOpen
                          ? 'bg-red-500/10 border-red-500/40 text-red-400'
                          : 'bg-emerald-500/10 border-emerald-500/40 text-emerald-400'
                      }`}
                    >
                      {isOpen ? 'Open' : item.status || 'Resolved'}
                    </span>
                    <span className="text-[10px] font-mono text-zinc-500">
                      {formatTime(item.created_at)}
                    </span>
                  </div>
                  <p className="text-xs font-bold text-white">
                    {item.staff_name}
                    {item.staff_badge ? ` (${item.staff_badge})` : ''}
                  </p>
                  <p className="text-xs text-zinc-300 whitespace-pre-wrap break-words leading-relaxed">
                    {item.message}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() => updateStatus(item.id, isOpen ? 'resolved' : 'open')}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border disabled:opacity-40 ${
                      isOpen
                        ? 'bg-emerald-500/20 hover:bg-emerald-500/30 border-emerald-500/40 text-emerald-400'
                        : 'bg-zinc-800 hover:bg-zinc-700 border-zinc-700 text-zinc-200'
                    }`}
                  >
                    {isOpen ? 'Mark Resolved' : 'Reopen'}
                  </button>
                  <button
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() => deleteIssue(item.id)}
                    className="px-2.5 py-1.5 rounded-xl bg-zinc-950 hover:bg-red-500/20 border border-zinc-800 text-zinc-400 hover:text-red-400 text-[11px] font-bold disabled:opacity-40"
                    title="Delete report"
                  >
                    Delete
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};