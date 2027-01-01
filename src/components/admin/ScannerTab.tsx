import React, { useState, useEffect } from 'react';
import { Html5QrcodeScanner } from 'html5-qrcode';

interface Reservation {
  id: number;
  customer_name: string;
  phone: string;
  date: string;
  time: string;
  guests: string;
  unit_booked: string;
  total_amount: number;
  ticket_code: string;
  payment_status: string;
  status: string;
  created_at: string;
}

interface ScannerTabProps {
  reservations: Reservation[];
  passSearch: string;
  setPassSearch: (val: string) => void;
  searchResult: Reservation | null;
  onSearch: (e: React.FormEvent) => void;
  onCheckIn: (id: number, currentStatus: string) => void;
  onExportCSV: () => void;
  totalRevenue: number;
  loading: boolean;
}

const needsPaymentCheck = (res: Reservation): boolean => {
  const st = String(res.status || '').toLowerCase();
  const pay = String(res.payment_status || '').toLowerCase();
  return st.includes('pending') || pay.includes('manual till');
};

export const ScannerTab: React.FC<ScannerTabProps> = ({
  reservations,
  passSearch,
  setPassSearch,
  searchResult,
  onSearch,
  onCheckIn,
  onExportCSV,
  totalRevenue,
  loading,
}) => {
  const [showCamera, setShowCamera] = useState(false);
  const todayStr = new Date().toISOString().slice(0, 10);

  const getDynamicStatus = (res: Reservation) => {
    if (res.status === 'Checked-In') return 'Checked-In';
    if (res.date < todayStr) return 'Expired';
    if (needsPaymentCheck(res)) return 'Check SMS';
    return res.status || 'Confirmed';
  };

  useEffect(() => {
    let scanner: Html5QrcodeScanner | null = null;

    if (showCamera) {
      scanner = new Html5QrcodeScanner(
        'qr-reader',
        { fps: 10, qrbox: { width: 250, height: 250 } },
        false
      );

      scanner.render(
        (decodedText) => {
          setPassSearch(decodedText);
          setShowCamera(false);
          scanner?.clear();
        },
        () => {}
      );
    }

    return () => {
      if (scanner) {
        scanner.clear().catch(() => {});
      }
    };
  }, [showCamera, setPassSearch]);

  const resultStatus = searchResult ? getDynamicStatus(searchResult) : null;

  return (
    <div className="space-y-3 sm:space-y-5">
      {/* Compact Metrics Header */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-4">
        <div className="col-span-2 sm:col-span-1 bg-zinc-950 border border-zinc-800/80 rounded-xl sm:rounded-2xl p-3 sm:p-4 flex justify-between items-center gap-2">
          <div className="min-w-0">
            <span className="text-[9px] sm:text-[10px] text-zinc-500 font-bold uppercase tracking-wider block truncate">
              Total Revenue (Till 1815773)
            </span>
            <p className="text-lg sm:text-xl font-black text-amber-400 mt-0.5 sm:mt-1 font-mono">
              KES {totalRevenue.toLocaleString()}
            </p>
          </div>
          <button
            onClick={onExportCSV}
            className="bg-zinc-800 hover:bg-zinc-700 text-amber-400 text-[10px] px-2.5 py-1.5 rounded-lg font-bold transition flex items-center gap-1 shrink-0"
          >
            <span>📥</span> CSV
          </button>
        </div>

        <div className="bg-zinc-950 border border-zinc-800/80 rounded-xl sm:rounded-2xl p-3 sm:p-4">
          <span className="text-[9px] sm:text-[10px] text-zinc-500 font-bold uppercase tracking-wider block truncate">
            Reservations
          </span>
          <p className="text-lg sm:text-xl font-black text-white mt-0.5 sm:mt-1 font-mono">
            {reservations.length}
          </p>
        </div>

        <div className="bg-zinc-950 border border-zinc-800/80 rounded-xl sm:rounded-2xl p-3 sm:p-4">
          <span className="text-[9px] sm:text-[10px] text-zinc-500 font-bold uppercase tracking-wider block truncate">
            Checked-In
          </span>
          <p className="text-lg sm:text-xl font-black text-emerald-400 mt-0.5 sm:mt-1 font-mono">
            {reservations.filter((r) => r.status === 'Checked-In').length}
          </p>
        </div>
      </div>

      {/* Verification Inputs — stacks cleanly on mobile, inline on sm+ */}
      <div className="space-y-2.5 sm:space-y-3">
        <form onSubmit={onSearch} className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            autoComplete="off"
            data-lpignore="true"
            placeholder="Pass Code (e.g. RL-VIP-104227) or Phone..."
            value={passSearch}
            onChange={(e) => setPassSearch(e.target.value)}
            className="flex-1 min-w-0 bg-zinc-950 border border-zinc-800 rounded-xl px-3 sm:px-4 py-2.5 sm:py-3 text-xs sm:text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-amber-500 font-mono"
          />
          <div className="grid grid-cols-2 sm:flex gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowCamera(!showCamera)}
              className="bg-zinc-800 hover:bg-zinc-700 text-white font-bold px-3 sm:px-4 py-2.5 sm:py-3 rounded-xl transition text-xs whitespace-nowrap border border-zinc-700"
            >
              {showCamera ? 'Close Camera' : '📷 Camera QR'}
            </button>
            <button
              type="submit"
              className="bg-amber-500 hover:bg-amber-600 text-black font-bold px-3 sm:px-6 py-2.5 sm:py-3 rounded-xl transition text-xs sm:text-sm whitespace-nowrap shadow-lg shadow-amber-500/10"
            >
              Verify Pass
            </button>
          </div>
        </form>

        {/* Camera Scanner Viewfinder */}
        {showCamera && (
          <div className="bg-zinc-950 border border-amber-500/40 p-3 sm:p-4 rounded-xl sm:rounded-2xl text-center space-y-2.5 sm:space-y-3">
            <h5 className="text-[11px] sm:text-xs font-bold text-amber-400 uppercase tracking-wider">
              Point Camera at Customer QR Code
            </h5>
            <div id="qr-reader" className="max-w-md mx-auto overflow-hidden rounded-xl"></div>
          </div>
        )}
      </div>

      {/* Search Result Inspector */}
      {searchResult && (
        <div
          className={`rounded-xl sm:rounded-2xl p-3.5 sm:p-5 space-y-3 border ${
            resultStatus === 'Checked-In'
              ? 'bg-red-500/10 border-red-500/50'
              : resultStatus === 'Expired'
              ? 'bg-zinc-900 border-red-500/40'
              : 'bg-amber-500/10 border-amber-500/40'
          }`}
        >
          {resultStatus === 'Checked-In' && (
            <div className="p-2.5 rounded-xl bg-red-500/20 border border-red-500/40 text-red-300 text-[11px] font-bold animate-pulse">
              🛑 ALREADY CHECKED-IN — DO NOT ADMIT TWICE! Check guest wristband / UV stamp before letting them re-enter.
            </div>
          )}

          {resultStatus === 'Check SMS' && (
            <div className="p-2.5 rounded-xl bg-amber-500/20 border border-amber-500/50 text-amber-200 text-[11px] font-bold">
              ⚠️ MANUAL TILL PAYMENT — Verify the real M-Pesa / Airtel SMS on the lounge phone before checking in.
            </div>
          )}

          {resultStatus !== 'Checked-In' && resultStatus !== 'Expired' && resultStatus !== 'Check SMS' && (
            <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-[10px] font-bold">
              ✅ Valid single-use pass — mark Checked-In and issue physical wristband / UV stamp at the gate.
            </div>
          )}

          <div className="flex flex-col sm:flex-row justify-between items-start gap-2.5">
            <div className="min-w-0">
              <span className="text-[10px] bg-amber-500/20 text-amber-400 border border-amber-500/30 px-2 py-0.5 rounded-full font-bold font-mono">
                {searchResult.ticket_code}
              </span>
              <h4 className="text-base sm:text-lg font-bold text-white mt-1 truncate">
                {searchResult.customer_name}
              </h4>
              <p className="text-[11px] sm:text-xs text-zinc-400">
                {searchResult.phone} • {searchResult.guests}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <span
                className={`text-[10px] px-2.5 py-1 rounded-lg font-bold uppercase font-mono ${
                  resultStatus === 'Checked-In'
                    ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                    : resultStatus === 'Expired'
                    ? 'bg-red-500/20 text-red-400 border border-red-500/40'
                    : 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
                }`}
              >
                {resultStatus}
              </span>

              {resultStatus !== 'Expired' && (
                <button
                  onClick={() => onCheckIn(searchResult.id, searchResult.status)}
                  className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl text-[11px] sm:text-xs font-bold transition whitespace-nowrap ${
                    searchResult.status === 'Checked-In'
                      ? 'bg-emerald-500 text-black'
                      : 'bg-zinc-800 hover:bg-zinc-700 text-white'
                  }`}
                >
                  {searchResult.status === 'Checked-In' ? '✓ Checked-In (Undo)' : 'Mark Checked-In'}
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs border-t border-zinc-800/70 pt-2.5 sm:pt-3">
            <div>
              <span className="text-zinc-500 block text-[10px]">Unit Booked:</span>
              <p className="font-semibold text-white">{searchResult.unit_booked}</p>
            </div>
            <div>
              <span className="text-zinc-500 block text-[10px]">Date &amp; Time:</span>
              <p className="font-semibold text-zinc-300">
                {searchResult.date} @ {searchResult.time}
              </p>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <span className="text-zinc-500 block text-[10px]">Amount Paid:</span>
              <p className="font-semibold text-amber-400 font-mono">
                KES {Number(searchResult.total_amount).toLocaleString()}
              </p>
            </div>
          </div>

          {searchResult.payment_status && (
            <p className="text-[11px] font-mono text-zinc-300 bg-zinc-950/80 border border-zinc-800 rounded-lg px-2.5 py-1.5">
              Payment Note: {searchResult.payment_status}
            </p>
          )}
        </div>
      )}

      {/* Reservations Data Table */}
      <div className="space-y-2 sm:space-y-3">
        <h4 className="text-[11px] sm:text-xs font-bold text-zinc-400 tracking-wider">
          ALL LIVE RESERVATIONS
        </h4>
        <div className="bg-zinc-950 border border-zinc-800/80 rounded-xl sm:rounded-2xl overflow-x-auto">
          <table className="w-full text-left text-[11px] sm:text-xs whitespace-nowrap">
            <thead className="bg-zinc-900/80 text-zinc-400 uppercase text-[9px] sm:text-[10px] border-b border-zinc-800">
              <tr>
                <th className="p-2.5 sm:p-3">Pass Code</th>
                <th className="p-2.5 sm:p-3">Guest Name</th>
                <th className="p-2.5 sm:p-3">Phone</th>
                <th className="p-2.5 sm:p-3">Unit</th>
                <th className="p-2.5 sm:p-3">Date/Time</th>
                <th className="p-2.5 sm:p-3">Amount</th>
                <th className="p-2.5 sm:p-3">Status</th>
                <th className="p-2.5 sm:p-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-900 text-zinc-300">
              {reservations.map((r) => {
                const effectiveStatus = getDynamicStatus(r);
                const isExpired = effectiveStatus === 'Expired';

                return (
                  <tr key={r.id} className="hover:bg-zinc-900/40 transition">
                    <td className="p-2.5 sm:p-3 font-mono text-amber-400 font-bold">
                      {r.ticket_code}
                    </td>
                    <td className="p-2.5 sm:p-3 font-semibold text-white">{r.customer_name}</td>
                    <td className="p-2.5 sm:p-3 text-zinc-400 font-mono">{r.phone}</td>
                    <td className="p-2.5 sm:p-3">{r.unit_booked}</td>
                    <td className="p-2.5 sm:p-3 text-zinc-400 font-mono">
                      {r.date} @ {r.time}
                    </td>
                    <td className="p-2.5 sm:p-3 font-bold text-amber-400 font-mono">
                      KES {Number(r.total_amount).toLocaleString()}
                    </td>
                    <td className="p-2.5 sm:p-3">
                      <span
                        className={`text-[9px] px-2 py-0.5 rounded-full font-bold uppercase font-mono inline-block ${
                          effectiveStatus === 'Checked-In'
                            ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                            : isExpired
                            ? 'bg-red-500/20 text-red-400 border border-red-500/30'
                            : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                        }`}
                      >
                        {effectiveStatus}
                      </span>
                    </td>
                    <td className="p-2.5 sm:p-3 text-right">
                      {isExpired ? (
                        <span className="text-[10px] text-zinc-600 font-mono italic">Expired</span>
                      ) : (
                        <button
                          onClick={() => onCheckIn(r.id, r.status)}
                          className="bg-zinc-800 hover:bg-zinc-700 text-zinc-200 px-2.5 sm:px-3 py-1 rounded-lg text-[10px] font-bold transition"
                        >
                          {r.status === 'Checked-In' ? 'Undo' : 'Check-In'}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
              {reservations.length === 0 && !loading && (
                <tr>
                  <td colSpan={8} className="p-6 text-center text-zinc-500 font-mono">
                    No reservations found in database yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};