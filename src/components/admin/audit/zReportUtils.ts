export interface ZReportShiftSummary {
  id: number;
  name: string;
  badge: string;
  claimedCount: number;
  deliveredCount: number;
  cashSettlement: number;
  mpesaSettlement: number;
  cardSettlement: number;
  totalSettlements: number;
}

export interface ZReportTotals {
  cash: number;
  mpesa: number;
  card: number;
  grandTotal: number;
  deliveredOrders: number;
  claimedOrders: number;
  closedCount: number;
}

export const computeZReportTotals = (
  shifts: ZReportShiftSummary[],
  closedIds: number[]
): ZReportTotals => {
  return shifts.reduce<ZReportTotals>(
    (acc, s) => {
      acc.cash += s.cashSettlement;
      acc.mpesa += s.mpesaSettlement;
      acc.card += s.cardSettlement;
      acc.grandTotal += s.totalSettlements;
      acc.deliveredOrders += s.deliveredCount;
      acc.claimedOrders += s.claimedCount;
      if (closedIds.includes(s.id)) acc.closedCount += 1;
      return acc;
    },
    { cash: 0, mpesa: 0, card: 0, grandTotal: 0, deliveredOrders: 0, claimedOrders: 0, closedCount: 0 }
  );
};

export const buildWhatsAppZReport = (
  shifts: ZReportShiftSummary[],
  closedIds: number[]
): string => {
  const totals = computeZReportTotals(shifts, closedIds);
  const dateLabel = new Date().toLocaleDateString('en-KE', {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
  const timeLabel = new Date().toLocaleTimeString('en-KE', {
    hour: '2-digit',
    minute: '2-digit',
  });

  const waiterLines = shifts
    .filter((s) => s.deliveredCount > 0 || s.claimedCount > 0)
    .map(
      (s) =>
        `• ${s.name} (${s.badge}): KES ${s.totalSettlements.toLocaleString()} ` +
        `[Cash ${s.cashSettlement.toLocaleString()} | M-Pesa ${s.mpesaSettlement.toLocaleString()}` +
        `${s.cardSettlement > 0 ? ` | Card ${s.cardSettlement.toLocaleString()}` : ''}]` +
        ` - ${s.deliveredCount}/${s.claimedCount} delivered` +
        `${closedIds.includes(s.id) ? ' (CLOSED)' : ' (OPEN)'}`
    );

  return [
    `*RAPID LOUNGE VOI — END OF DAY Z-REPORT*`,
    `Date: ${dateLabel} • ${timeLabel}`,
    `Shifts Closed: ${totals.closedCount}/${shifts.length}`,
    ``,
    `*TOTALS SUMMARY*`,
    `Cash to Hand Over: KES ${totals.cash.toLocaleString()}`,
    `M-Pesa Verified: KES ${totals.mpesa.toLocaleString()}`,
    `Card (PDQ): KES ${totals.card.toLocaleString()}`,
    `*GRAND TOTAL: KES ${totals.grandTotal.toLocaleString()}*`,
    `Orders Delivered: ${totals.deliveredOrders} / ${totals.claimedOrders}`,
    ``,
    `*WAITER BREAKDOWN*`,
    ...(waiterLines.length > 0 ? waiterLines : ['• No shift orders recorded today.']),
  ].join('\n');
};

export const openWhatsAppZReport = (
  shifts: ZReportShiftSummary[],
  closedIds: number[]
) => {
  const text = buildWhatsAppZReport(shifts, closedIds);
  const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
  window.open(url, '_blank', 'noopener,noreferrer');
};

export const printZReport = (
  shifts: ZReportShiftSummary[],
  closedIds: number[]
) => {
  const totals = computeZReportTotals(shifts, closedIds);
  const now = new Date().toLocaleString('en-KE');

  const rows = shifts
    .map(
      (s) => `
      <tr>
        <td>${s.name}<br/><small>${s.badge}</small></td>
        <td style="text-align:right;">${s.deliveredCount}/${s.claimedCount}</td>
        <td style="text-align:right;">${s.cashSettlement.toLocaleString()}</td>
        <td style="text-align:right;">${s.mpesaSettlement.toLocaleString()}</td>
        <td style="text-align:right;"><strong>${s.totalSettlements.toLocaleString()}</strong></td>
      </tr>`
    )
    .join('');

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Rapid Lounge Voi - Z-Report</title>
  <style>
    @page { size: 80mm auto; margin: 4mm; }
    body { font-family: monospace; width: 72mm; margin: 0 auto; color: #000; font-size: 11px; }
    .center { text-align: center; }
    .bold { font-weight: bold; }
    .line { border-top: 1px dashed #000; margin: 8px 0; }
    table { width: 100%; border-collapse: collapse; margin-top: 6px; font-size: 10px; }
    th, td { padding: 3px 0; border-bottom: 1px dotted #ccc; vertical-align: top; }
    th { text-align: left; border-bottom: 1px solid #000; }
    .row { display: flex; justify-content: space-between; margin: 3px 0; }
    .total { font-size: 13px; font-weight: bold; margin-top: 6px; }
  </style>
</head>
<body>
  <div class="center bold" style="font-size:15px;">RAPID LOUNGE VOI</div>
  <div class="center bold">END-OF-DAY Z-REPORT</div>
  <div class="center" style="font-size:10px;">${now}</div>
  <div class="line"></div>
  <div class="row"><span>Shifts Closed:</span><span>${totals.closedCount} / ${shifts.length}</span></div>
  <div class="row"><span>Orders Delivered:</span><span>${totals.deliveredOrders} / ${totals.claimedOrders}</span></div>
  <div class="line"></div>
  <div class="row"><span>Cash to Hand Over:</span><span>KES ${totals.cash.toLocaleString()}</span></div>
  <div class="row"><span>M-Pesa Verified:</span><span>KES ${totals.mpesa.toLocaleString()}</span></div>
  <div class="row"><span>Card (PDQ):</span><span>KES ${totals.card.toLocaleString()}</span></div>
  <div class="row total"><span>GRAND TOTAL:</span><span>KES ${totals.grandTotal.toLocaleString()}</span></div>
  <div class="line"></div>
  <div class="bold">WAITER BREAKDOWN</div>
  <table>
    <thead>
      <tr>
        <th>Staff</th>
        <th style="text-align:right;">Ord</th>
        <th style="text-align:right;">Cash</th>
        <th style="text-align:right;">M-P</th>
        <th style="text-align:right;">Total</th>
      </tr>
    </thead>
    <tbody>${rows || '<tr><td colspan="5" class="center">No shifts recorded</td></tr>'}</tbody>
  </table>
  <div class="line"></div>
  <div style="margin-top:14px;">Manager Sign: ___________________</div>
  <div style="margin-top:14px;">Owner Sign: _____________________</div>
  <div class="center" style="margin-top:12px; font-size:10px;">--- END OF Z-REPORT ---</div>
</body>
</html>`;

  const win = window.open('', '_blank', 'width=380,height=640');
  if (!win) return;
  win.document.open();
  win.document.write(html);
  win.document.close();
  win.focus();
  setTimeout(() => {
    win.print();
    win.close();
  }, 250);
};