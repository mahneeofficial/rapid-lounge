import React, { useEffect, useState, useCallback } from 'react';
import { supabase } from '../../supabaseClient';
import { adminUpdate, adminDelete } from '../../utils/adminApi';

interface StaffIssueRow {
  id: number;
  staff_name: string;
  staff_badge?: string;
  staff_role: string;
  category?: string;
  message: string;
  status: string;
  created_at?: string;
}

const ROLE_LABELS: Record<string, string> = {
  waiter: 'Waiter',
  bartender: 'Bartender',
  chef: 'Kitchen Manager',
  cashier: 'Cashier',
  housekeeping: 'Room Checker',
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
  const [filter, setFilter] = useState<'open' | 'resolved' | 'all'>('open');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadIssues = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('staff_issues')
      .select('*')
      .order('id', { ascending: false })
      .limit(100);

    if (error) {
      setMsg({ type: 'err', text: 'Could not load staff issues. Verify the staff_issues table.' });
    } else {
      setRows((data as StaffIssueRow[]) || []);
    }
    setLoading(false);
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
      setMsg({ type: 'ok', text: `Issue #${id} marked as ${nextStatus.toUpperCase()}.` });
    } catch (err: any) {
      setMsg({ type: 'err', text: err?.message || 'Could not update issue status.' });
    } finally {
      setBusyId(null);
    }
  };

  const deleteIssue = async (id: number) => {
    if (!window.confirm('Delete this staff issue report permanently?')) return;
    setBusyId(id);
    try {
      await adminDelete('staff_issues', id);
      setRows((prev) => prev.filter((r) => r.id !== id));
    } catch (err: any) {
      setMsg({ type: 'err', text: err?.message || 'Could not delete issue report.' });
    } finally {
      setBusyId(null);
    }
  };

  const visible = rows.filter((r) => {
    const statusOk = filter === 'all' ? true : (r.status || 'open') === filter;
    const roleOk = roleFilter === 'all' ? true : r.staff_role === roleFilter;
    return statusOk && roleOk;
  });

  const openCount = rows.filter((r) => (r.status || 'open') === 'open').length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-zinc-950/80 border border-zinc-800 p-5 rounded-3xl">
        <div>
          <span className="text-[10px] text-amber-400 font-mono font-bold uppercase tracking-wider">
            Internal Staff Reports
          </span>
          <h3 className="text-xl font-serif font-black text-white">STAFF ISSUES &amp; REPORTS</h3>
          <p className="text-xs text-zinc-400">
            Issues submitted from Waiter, Bartender, Kitchen Manager, Cashier, and Room Checker portals.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl px-4 py-2 text-center">
            <p className="text-[10px] text-zinc-500 font-mono uppercase">Open</p>
            <p className="text-sm font-black text-amber-400 font-mono">{openCount}</p>
          </div>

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
          </select>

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
        <div className="p-10 text-center text-xs text-zinc-500 font-mono">Loading staff issues...</div>
      ) : visible.length === 0 ? (
        <div className="p-10 bg-zinc-950/60 border border-zinc-800 rounded-3xl text-center text-xs text-zinc-500 font-mono">
          No {filter === 'all' ? '' : `${filter} `}staff issues found.
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((item) => {
            const isOpen = (item.status || 'open') === 'open';
            const roleLabel = ROLE_LABELS[item.staff_role] || item.staff_role;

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
                      {isOpen ? 'Open' : 'Resolved'}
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