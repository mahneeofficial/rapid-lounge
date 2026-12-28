export type PaymentKind = 'cash' | 'card' | 'mpesa';

const KITCHEN_KEYWORDS = [
  'nyama', 'choma', 'chicken', 'beef', 'pork', 'mutton', 'goat', 'fish', 'tilapia',
  'fries', 'chips', 'ugali', 'rice', 'pilau', 'biryani', 'burger', 'pizza', 'wings',
  'sausage', 'smokie', 'mutura', 'samosa', 'kebab', 'steak', 'platter', 'food',
  'salad', 'soup', 'mbuzi', 'kuku', 'samaki', 'chapati', 'naan', 'sandwich', 'wrap',
  'breakfast', 'egg', 'omelette', 'pancake', 'snack', 'biting', 'bite', 'grill',
];

export const parseUnitBooked = (unitBooked: string = '') => {
  const cashChangeMatch = unitBooked.match(/\[CASH:[^\]]+\]/i);
  const cashChangeNote = cashChangeMatch ? cashChangeMatch[0].replace(/^\[|\]$/g, '').trim() : '';
  const cleaned = unitBooked.replace(/\s*\[CASH:[^\]]+\]/gi, '').trim();

  const match = cleaned.match(/^(.*?)\s*\[(.*)\]$/);
  if (match) return { table: match[1].trim(), items: match[2].trim(), cashChangeNote };
  return { table: cleaned || 'Counter / Walk-in', items: '', cashChangeNote };
};

export const getPaymentKind = (order: any): PaymentKind => {
  const method = String(order?.payment_method || '').toUpperCase();
  const status = String(order?.status || '').toUpperCase();
  const desc = String(order?.unit_booked || '').toUpperCase();

  if (method.includes('CARD') || method.includes('PDQ') || status.includes('CARD') || status.includes('PDQ')) {
    return 'card';
  }
  if (method.includes('CASH') || status.includes('CASH') || desc.includes('[CASH:')) {
    return 'cash';
  }
  return 'mpesa';
};

export const isCompletedStatus = (status: string = '') => {
  const up = status.toUpperCase();
  return up.includes('DELIVERED') || up.includes('COMPLETED');
};

export const isNoShowStatus = (status: string = '') => status.toUpperCase().includes('NO-SHOW');

export const getOrderSlaInfo = (createdAt?: string, nowMs: number = Date.now()) => {
  if (!createdAt) return null;
  const createdMs = new Date(createdAt).getTime();
  if (Number.isNaN(createdMs)) return null;

  const mins = Math.max(0, Math.floor((nowMs - createdMs) / 60000));
  const label = mins < 1 ? 'Just now' : mins < 60 ? `${mins}m` : `${Math.floor(mins / 60)}h ${mins % 60}m`;

  if (mins >= 15) {
    return {
      mins,
      label: `🔥 ${label}`,
      className: 'bg-red-500/20 text-red-400 border-red-500/50 animate-pulse',
    };
  }
  if (mins >= 8) {
    return {
      mins,
      label: `⏱ ${label}`,
      className: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    };
  }
  return {
    mins,
    label: `⏱ ${label}`,
    className: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  };
};

export const splitOrderItems = (itemsText: string, stationMap: Record<string, 'bar' | 'kitchen'>) => {
  const rawParts = itemsText
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);

  const kitchen: string[] = [];
  const bar: string[] = [];

  rawParts.forEach((part) => {
    const cleanName = part.replace(/^\d+x\s+/i, '').trim().toLowerCase();
    const explicitStation = stationMap[cleanName];

    if (explicitStation === 'kitchen') {
      kitchen.push(part);
    } else if (explicitStation === 'bar') {
      bar.push(part);
    } else {
      const isKitchen = KITCHEN_KEYWORDS.some((kw) => cleanName.includes(kw));
      if (isKitchen) kitchen.push(part);
      else bar.push(part);
    }
  });

  return { kitchen, bar };
};

export const printThermalKot = (
  order: any,
  station: 'ALL' | 'BAR' | 'KITCHEN',
  stationMap: Record<string, 'bar' | 'kitchen'>
) => {
  const { table, items, cashChangeNote } = parseUnitBooked(order.unit_booked);
  const { kitchen, bar } = splitOrderItems(items, stationMap);
  const payment = getPaymentKind(order);
  const amount = Number(order.total_amount || 0).toLocaleString();

  const chosenItems =
    station === 'BAR' ? bar : station === 'KITCHEN' ? kitchen : [...kitchen, ...bar];
  const displayItems = chosenItems.length > 0 ? chosenItems : [items || table];

  const paymentBoxText =
    payment === 'cash'
      ? `CASH ON DELIVERY - COLLECT KES ${amount}${cashChangeNote ? `<br/><small>${cashChangeNote}</small>` : ''}`
      : payment === 'card'
      ? `CARD (PDQ) - KES ${amount}`
      : `PAID M-PESA - KES ${amount}`;

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>KOT ${order.ticket_code}</title>
  <style>
    @page { size: 80mm auto; margin: 4mm; }
    body { font-family: monospace; width: 72mm; margin: 0 auto; color: #000; font-size: 12px; }
    .center { text-align: center; }
    .bold { font-weight: bold; }
    .lg { font-size: 16px; }
    .line { border-top: 1px dashed #000; margin: 8px 0; }
    ul { padding-left: 16px; margin: 6px 0; }
    li { margin: 4px 0; font-size: 13px; font-weight: bold; }
    .box { border: 2px solid #000; padding: 6px; text-align: center; font-weight: bold; margin: 8px 0; }
  </style>
</head>
<body>
  <div class="center bold lg">RAPID LOUNGE VOI</div>
  <div class="center bold">${station === 'ALL' ? 'ORDER TICKET (KOT)' : `${station} STATION KOT`}</div>
  <div class="line"></div>
  <div><strong>Ticket:</strong> ${order.ticket_code || '-'}</div>
  <div><strong>Table:</strong> ${table}</div>
  <div><strong>Guest:</strong> ${order.customer_name || 'Walk-in'}</div>
  <div><strong>Time:</strong> ${new Date().toLocaleString()}</div>
  ${order.claimed_by ? `<div><strong>Waiter:</strong> ${order.claimed_by}</div>` : ''}
  <div class="line"></div>
  <div class="bold">ITEMS:</div>
  <ul>${displayItems.map((i) => `<li>${i}</li>`).join('')}</ul>
  <div class="line"></div>
  <div class="box">${paymentBoxText}</div>
  <div class="center" style="margin-top: 10px; font-size: 10px;">--- END OF TICKET ---</div>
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