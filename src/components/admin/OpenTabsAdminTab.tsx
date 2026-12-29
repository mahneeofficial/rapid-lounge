import React, { useEffect, useState, useCallback } from 'react';

interface TabItem {
  id?: number | string;
  name: string;
  qty: number;
  price: number;
}

interface AdminTabRow {
  id: number;
  table_code: string;
  customer_name: string;
  phone?: string;
  items: TabItem[];
  subtotal: number;
  status: string;
  updated_at?: string;
}

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000';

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

export const OpenTabsAdminTab: React.FC = () => {
  const [rows, setRows] = useState<AdminTabRow[]>([]);
  const [filter, setFilter] = useState<'open' | 'all'>('open');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [transferTabId, setTransferTabId] = useState<number | null>(null);
  const [targetTableCode, setTargetTableCode] = useState('');
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadTabs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/tabs`, { credentials: 'include' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage({ type: 'err', text: json?.error || 'Could not load table tabs.' });
      } else {
        setRows(Array.isArray(json?.data) ? json.data : []);
      }
    } catch {
      setMessage({ type: 'err', text: 'Server offline while loading table tabs.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTabs();
  }, [loadTabs]);

  const updateStatus = async (id: number, status: 'paid' | 'closed' | 'voided') => {
    const label = status === 'voided' ? 'VOID' : status.toUpperCase();
    if (!window.confirm(`Mark this tab as ${label}? This action is logged.`)) return;

    setBusyId(id);
    setMessage(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/tabs/${id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ status }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) {
        setMessage({ type: 'err', text: json?.error || 'Could not update tab status.' });
      } else {
        setRows((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)));
        setMessage({ type: 'ok', text: `Tab #${id} marked as ${label}.` });
      }
    } catch {
      setMessage({ type: 'err', text: 'Server offline while updating tab.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleTransferOrMerge = async (tab: AdminTabRow) => {
    const nextCode = targetTableCode.trim().toUpperCase();
    if (!nextCode) return;

    setBusyId(tab.id);
    setMessage(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/tabs/${tab.id}/transfer`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ targetTableCode: nextCode }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) {
        setMessage({ type: 'err', text: json?.error || 'Could not transfer/merge tab.' });
      } else {
        setMessage({ type: 'ok', text: json.message || `Updated tab #${tab.id}.` });
        setTransferTabId(null);
        setTargetTableCode('');
        await loadTabs();
      }
    } catch {
      setMessage({ type: 'err', text: 'Server offline while transferring tab.' });
    } finally {
      setBusyId(null);
    }
  };

  const visibleRows = filter === 'open' ? rows.filter((r) => r.status === 'open') : rows;
  const openTotal = rows
    .filter((r) => r.status === 'open')
    .reduce((sum, r) => sum + Number(r.subtotal || 0), 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-zinc-950/80 border border-zinc-800 p-5 rounded-3xl">
        <div>
          <span className="text-[10px] text-amber-400 font-mono font-bold uppercase tracking-wider">
            Admin Audit Control
          </span>
          <h3 className="text-xl font-serif font-black text-white">OPEN TABLE TABS</h3>
          <p className="text-xs text-zinc-400">
            Transfer, merge, close, or void open tabs. Every change is audit-logged.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl px-4 py-2 text-center">
            <p className="text-[10px] text-zinc-500 font-mono uppercase">Open Exposure</p>
            <p className="text-sm font-black text-amber-400 font-mono">
              KES {openTotal.toLocaleString()}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setFilter(filter === 'open' ? 'all' : 'open')}
            className="px-3 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-bold text-zinc-200"
          >
            {filter === 'open' ? 'Show All' : 'Open Only'}
          </button>
          <button
            type="button"
            onClick={loadTabs}
            className="px-3 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-bold text-zinc-200"
          >
            ↻ Refresh
          </button>
        </div>
      </div>

      {message && (
        <div
          className={`text-xs font-bold p-3 rounded-2xl border ${
            message.type === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-400'
              : 'bg-red-500/10 border-red-500/40 text-red-400'
          }`}
        >
          {message.text}
        </div>
      )}

      {loading ? (
        <div className="p-10 text-center text-xs text-zinc-500 font-mono">Loading tabs...</div>
      ) : visibleRows.length === 0 ? (
        <div className="p-10 bg-zinc-950/60 border border-zinc-800 rounded-3xl text-center text-xs text-zinc-500 font-mono">
          No {filter === 'open' ? 'open ' : ''}table tabs found.
        </div>
      ) : (
        <div className="space-y-3">
          {visibleRows.map((tab) => (
            <div
              key={tab.id}
              className="bg-zinc-900/80 border border-zinc-800 rounded-2xl p-4 space-y-3"
            >
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/40 text-amber-400 text-[10px] font-mono font-bold">
                      {tab.table_code}
                    </span>
                    <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-md bg-zinc-950 border border-zinc-800 text-zinc-300">
                      {tab.status}
                    </span>
                    <span className="text-[10px] font-mono text-zinc-500">
                      {formatTime(tab.updated_at)}
                    </span>
                  </div>
                  <p className="text-sm font-bold text-white">{tab.customer_name}</p>
                  <p className="text-[11px] font-mono text-zinc-400">
                    {tab.phone || 'No phone'} • {(Array.isArray(tab.items) ? tab.items : []).reduce((s, i) => s + Number(i.qty || 1), 0)} items
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-base font-black text-emerald-400 font-mono mr-2">
                    KES {Number(tab.subtotal || 0).toLocaleString()}
                  </span>
                  {tab.status === 'open' && (
                    <>
                      <button
                        type="button"
                        disabled={busyId === tab.id}
                        onClick={() => {
                          setTransferTabId(transferTabId === tab.id ? null : tab.id);
                          setTargetTableCode('');
                        }}
                        className="px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-400 text-[11px] font-bold disabled:opacity-40"
                      >
                        Transfer / Merge
                      </button>
                      <button
                        type="button"
                        disabled={busyId === tab.id}
                        onClick={() => updateStatus(tab.id, 'paid')}
                        className="px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-400 text-[11px] font-bold disabled:opacity-40"
                      >
                        Mark Paid
                      </button>
                      <button
                        type="button"
                        disabled={busyId === tab.id}
                        onClick={() => updateStatus(tab.id, 'closed')}
                        className="px-3 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[11px] font-bold disabled:opacity-40"
                      >
                        Close
                      </button>
                      <button
                        type="button"
                        disabled={busyId === tab.id}
                        onClick={() => updateStatus(tab.id, 'voided')}
                        className="px-3 py-1.5 rounded-xl bg-red-500/20 hover:bg-red-500/30 border border-red-500/40 text-red-400 text-[11px] font-bold disabled:opacity-40"
                      >
                        Void
                      </button>
                    </>
                  )}
                </div>
              </div>

              {transferTabId === tab.id && tab.status === 'open' && (
                <div className="pt-3 border-t border-zinc-800 flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    placeholder="Target table (e.g. VIP-01). Existing open tab auto-merges."
                    value={targetTableCode}
                    onChange={(e) => setTargetTableCode(e.target.value)}
                    className="flex-1 bg-zinc-950 border border-zinc-700 rounded-xl px-3 py-2 text-xs text-white font-mono uppercase focus:outline-none focus:border-amber-500"
                  />
                  <button
                    type="button"
                    disabled={busyId === tab.id || !targetTableCode.trim()}
                    onClick={() => handleTransferOrMerge(tab)}
                    className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-black text-xs font-bold disabled:opacity-40"
                  >
                    {busyId === tab.id ? 'Moving...' : 'Confirm Move / Merge'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTransferTabId(null);
                      setTargetTableCode('');
                    }}
                    className="px-3 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-bold"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};