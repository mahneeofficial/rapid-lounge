import React, { useState } from 'react';

export interface AuditLogEntry {
  event: string;
  name?: string;
  role?: string;
  id?: string | number;
  orderId?: string | number;
  reason?: string;
  ticketCode?: string;
  total?: number;
  timestamp: string;
}

interface AuditLogsViewProps {
  logs: AuditLogEntry[];
  loading: boolean;
  error: string;
  onRefresh: () => void;
}

export const AuditLogsView: React.FC<AuditLogsViewProps> = ({
  logs,
  loading,
  error,
  onRefresh,
}) => {
  const [logSearch, setLogSearch] = useState('');

  const filteredLogs = logs.filter((entry) => {
    if (!logSearch.trim()) return true;
    const q = logSearch.trim().toLowerCase();
    return (
      String(entry.event || '').toLowerCase().includes(q) ||
      String(entry.name || '').toLowerCase().includes(q) ||
      String(entry.reason || '').toLowerCase().includes(q) ||
      String(entry.ticketCode || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="bg-zinc-950 border border-zinc-800 p-5 rounded-2xl space-y-4">
      <div className="flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          placeholder="Search event, staff name, ticket code, or reason..."
          value={logSearch}
          onChange={(e) => setLogSearch(e.target.value)}
          className="flex-1 bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-amber-500"
        />
        <button type="button" onClick={onRefresh} className="px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-bold text-zinc-200">
          ↻ Refresh
        </button>
      </div>

      {loading ? (
        <p className="text-xs text-zinc-500 font-mono text-center py-6">Loading audit trail...</p>
      ) : error ? (
        <p className="text-xs text-red-400 font-mono text-center py-6">{error}</p>
      ) : filteredLogs.length === 0 ? (
        <p className="text-xs text-zinc-500 font-mono text-center py-6">No audit log entries match your search.</p>
      ) : (
        <div className="divide-y divide-zinc-900 max-h-[420px] overflow-y-auto">
          {filteredLogs.map((entry, idx) => (
            <div key={`${entry.timestamp}-${idx}`} className="py-3 flex flex-col sm:flex-row justify-between gap-2 text-xs">
              <div className="space-y-0.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-bold text-amber-400">{entry.event}</span>
                  {entry.name && <span className="text-white font-semibold">by {entry.name}</span>}
                  {entry.role && (
                    <span className="text-[10px] px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-zinc-400 uppercase font-mono">
                      {entry.role}
                    </span>
                  )}
                </div>
                {(entry.reason || entry.ticketCode || entry.orderId || entry.id !== undefined) && (
                  <p className="text-[11px] text-zinc-400 font-mono truncate">
                    {entry.ticketCode ? `Ticket: ${entry.ticketCode} ` : ''}
                    {entry.orderId ? `Order #${entry.orderId} ` : ''}
                    {entry.id !== undefined ? `Record #${entry.id} ` : ''}
                    {entry.total !== undefined ? `KES ${Number(entry.total).toLocaleString()} ` : ''}
                    {entry.reason ? `Reason: ${entry.reason}` : ''}
                  </p>
                )}
              </div>
              <span className="text-[10px] text-zinc-500 font-mono shrink-0">{new Date(entry.timestamp).toLocaleString()}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};