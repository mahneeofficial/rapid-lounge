export interface ReceiptOrderData {
  ticketCode: string;
  table: string;
  method: 'mpesa' | 'cash';
  total: number;
  customerName?: string | null;
  unitBooked?: string | null;
  status?: string | null;
  claimedBy?: string | null;
  createdAt?: string | null;
}

const parseItemsFromUnitBooked = (unitBooked?: string | null): string[] => {
  if (!unitBooked) return [];
  const cleaned = unitBooked.replace(/\s*\[CASH:[^\]]+\]/gi, '').trim();
  const match = cleaned.match(/\[(.*)\]$/);
  if (!match) return [];
  return match[1]
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
};

export const buildWhatsAppReceipt = (order: ReceiptOrderData): string => {
  const items = parseItemsFromUnitBooked(order.unitBooked);
  const dateStr = order.createdAt
    ? new Date(order.createdAt).toLocaleString('en-KE')
    : new Date().toLocaleString('en-KE');
  const methodLabel = order.method === 'cash' ? 'Cash on Delivery' : 'M-Pesa Verified';

  return [
    `*RAPID LOUNGE VOI — E-RECEIPT*`,
    `Ticket: ${order.ticketCode}`,
    `Date: ${dateStr}`,
    `Table/Section: ${order.table}`,
    ...(order.customerName ? [`Guest: ${order.customerName}`] : []),
    `Payment: ${methodLabel}`,
    ...(order.claimedBy ? [`Served By: ${order.claimedBy}`] : []),
    ``,
    ...(items.length > 0 ? [`*ITEMS:*`, ...items.map((i) => `• ${i}`), ``] : []),
    `*TOTAL: KES ${Number(order.total || 0).toLocaleString()}*`,
    `Status: ${order.status || 'Confirmed'}`,
    ``,
    `Asante kwa kutembelea Rapid Lounge Voi!`,
  ].join('\n');
};

export const openWhatsAppReceipt = (order: ReceiptOrderData): void => {
  const text = buildWhatsAppReceipt(order);
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
};

export const printCustomerReceipt = (order: ReceiptOrderData): void => {
  const items = parseItemsFromUnitBooked(order.unitBooked);
  const dateStr = order.createdAt
    ? new Date(order.createdAt).toLocaleString('en-KE')
    : new Date().toLocaleString('en-KE');
  const methodLabel = order.method === 'cash' ? 'CASH ON DELIVERY' : 'M-PESA PAID';

  const itemsHtml =
    items.length > 0
      ? `<ul>${items.map((i) => `<li>${i}</li>`).join('')}</ul>`
      : `<div style="font-size:11px;">Order @ ${order.table}</div>`;

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Receipt ${order.ticketCode}</title>
  <style>
    @page { size: 80mm auto; margin: 4mm; }
    body { font-family: monospace; width: 72mm; margin: 0 auto; color: #000; font-size: 11px; }
    .center { text-align: center; }
    .bold { font-weight: bold; }
    .line { border-top: 1px dashed #000; margin: 8px 0; }
    ul { padding-left: 14px; margin: 6px 0; }
    li { margin: 3px 0; }
    .total { font-size: 14px; font-weight: bold; display: flex; justify-content: space-between; margin: 6px 0; }
  </style>
</head>
<body>
  <div class="center bold" style="font-size:15px;">RAPID LOUNGE VOI</div>
  <div class="center" style="font-size:10px;">CUSTOMER E-RECEIPT</div>
  <div class="center" style="font-size:10px;">${dateStr}</div>
  <div class="line"></div>
  <div><strong>Ticket:</strong> ${order.ticketCode}</div>
  <div><strong>Table:</strong> ${order.table}</div>
  ${order.customerName ? `<div><strong>Guest:</strong> ${order.customerName}</div>` : ''}
  <div><strong>Payment:</strong> ${methodLabel}</div>
  ${order.claimedBy ? `<div><strong>Waiter:</strong> ${order.claimedBy}</div>` : ''}
  <div class="line"></div>
  <div class="bold">ITEMS:</div>
  ${itemsHtml}
  <div class="line"></div>
  <div class="total"><span>TOTAL</span><span>KES ${Number(order.total || 0).toLocaleString()}</span></div>
  <div class="center" style="margin-top:4px;">Status: ${order.status || 'Confirmed'}</div>
  <div class="line"></div>
  <div class="center" style="font-size:10px;">Sherehe Lazima! Thank you.</div>
</body>
</html>`;

  const win = window.open('', '_blank', 'width=360,height=600');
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