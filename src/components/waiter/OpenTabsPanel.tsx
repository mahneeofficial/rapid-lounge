import React, { useState, useEffect, useCallback } from 'react';

interface TabItem {
  id?: number | string;
  name: string;
  qty: number;
  price: number;
}

interface TableTab {
  id: number;
  table_code: string;
  customer_name: string;
  phone?: string;
  items: TabItem[];
  subtotal: number;
  status: string;
  updated_at?: string;
  created_at?: string;
}

interface OpenTabsPanelProps {
  sessionToken: string;
  onAuthExpired?: () => void;
}

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000').replace(/\/$/, '');
const HIGH_VALUE_TAB_THRESHOLD = 5000;

const maskPhone = (raw?: string): string => {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length < 7) return raw || 'N/A';
  return `${digits.slice(0, 4)}***${digits.slice(-3)}`;
};

const formatTime12Hour = (iso?: string): string => {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return '';
  }
};

export const OpenTabsPanel: React.FC<OpenTabsPanelProps> = ({
  sessionToken,
  onAuthExpired,
}) => {
  const [tabs, setTabs] = useState<TableTab[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const fetchTabs = useCallback(async () => {
    if (!sessionToken) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/staff/tabs`, {
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (res.status === 401) {
        onAuthExpired?.();
        return;
      }
      if (!res.ok) {
        setError('Could not load open table tabs.');
        return;
      }
      const json = await res.json().catch(() => ({}));
      setTabs(Array.isArray(json?.data) ? json.data : []);
      setError(null);
    } catch {
      setError('Server offline while loading open tabs.');
    } finally {
      setLoading(false);
    }
  }, [sessionToken, onAuthExpired]);

  useEffect(() => {
    fetchTabs();
    const interval = setInterval(fetchTabs, 5000);
    return () => clearInterval(interval);
  }, [fetchTabs]);

  return (
    <div className="bg-zinc-900/90 border border-zinc-800 rounded-3xl p-5 space-y-4 shadow-xl">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-3">
        <div>
          <h3 className="text-xs font-bold text-amber-400 uppercase tracking-wider font-mono">
            Open Table Tabs ({tabs.length})
          </h3>
          <p className="text-[11px] text-zinc-400">
            Verify each round verbally at the table before pouring. High-value tabs (KES 5,000+) are flagged.
          </p>
        </div>
        <button
          type="button"
          onClick={fetchTabs}
          className="px-3 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[11px] font-bold font-mono transition"
        >
          ↻ Refresh Tabs
        </button>
      </div>

      {error && (
        <div className="bg-red-500/10 border border-red-500/40 text-red-400 text-xs font-bold p-3 rounded-xl">
          {error}
        </div>
      )}

      {loading ? (
        <div className="p-6 text-center text-xs text-zinc-500 font-mono">
          Loading active table tabs...
        </div>
      ) : tabs.length === 0 ? (
        <div className="p-6 bg-zinc-950/60 border border-zinc-800/80 rounded-2xl text-center text-xs text-zinc-500 font-mono">
          No open table tabs right now.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {tabs.map((tab) => {
            const subtotal = Number(tab.subtotal || 0);
            const isHighValue = subtotal >= HIGH_VALUE_TAB_THRESHOLD;
            const isExpanded = expandedId === tab.id;
            const items = Array.isArray(tab.items) ? tab.items : [];
            const updatedLabel = formatTime12Hour(tab.updated_at || tab.created_at);

            return (
              <div
                key={tab.id}
                className={`bg-zinc-950 border rounded-2xl p-4 space-y-2.5 transition ${
                  isHighValue ? 'border-amber-500/60' : 'border-zinc-800'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/40 text-amber-400 text-[10px] font-mono font-bold">
                        {tab.table_code}
                      </span>
                      {isHighValue && (
                        <span className="px-2 py-0.5 rounded-md bg-red-500/20 border border-red-500/40 text-red-400 text-[9px] font-mono font-bold uppercase">
                          ⚠ Confirm Table
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-bold text-white mt-1">{tab.customer_name}</p>
                    <p className="text-[10px] text-zinc-400 font-mono">
                      {maskPhone(tab.phone)}
                      {updatedLabel ? ` • Updated ${updatedLabel}` : ''}
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="text-base font-black text-emerald-400 font-mono">
                      KES {subtotal.toLocaleString()}
                    </p>
                    <p className="text-[10px] text-zinc-500 font-mono">
                      {items.reduce((s, i) => s + Number(i.qty || 1), 0)} items
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setExpandedId(isExpanded ? null : tab.id)}
                  className="text-[10px] text-amber-400 hover:text-amber-300 underline font-mono"
                >
                  {isExpanded ? 'Hide items' : `View ${items.length} line item(s)`}
                </button>

                {isExpanded && (
                  <div className="pt-2 border-t border-zinc-800/80 space-y-1 text-[11px] font-mono">
                    {items.map((item, idx) => (
                      <div key={idx} className="flex justify-between text-zinc-300">
                        <span>
                          {item.qty}× {item.name}
                        </span>
                        <span className="text-amber-400">
                          KES {(Number(item.qty || 1) * Number(item.price || 0)).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};