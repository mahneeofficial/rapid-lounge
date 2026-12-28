const TRACKED_KEYWORDS = [
  'grill', 'nyama', 'food', 'snack', 'bar', 'drink', 'cocktail', 'beer',
  'spirit', 'wine', 'whisk', 'vodka', 'gin', 'rum', 'shot', 'bottle',
  'beverage', 'soft',
];

export const isTrackedKitchenBarItem = (item: any, savedMap: Record<number, any>) => {
  if (savedMap[item.id]) return true;
  const cat = String(item.category || '').toLowerCase();
  return TRACKED_KEYWORDS.some((kw) => cat.includes(kw));
};

export const parseSoldQuantitiesFromOrders = (orders: any[], targetDate: string) => {
  const soldByName: Record<string, number> = {};

  orders.forEach((o) => {
    const status = String(o?.status || '').toUpperCase();
    if (
      status.includes('NO-SHOW') ||
      status.includes('CANCELLED') ||
      status.includes('VOIDED')
    ) {
      return;
    }

    const rawDate = o?.created_at || o?.updated_at || '';
    if (rawDate && String(rawDate).slice(0, 10) !== targetDate) return;

    const cleaned = String(o?.unit_booked || '')
      .replace(/\s*\[CASH:[^\]]+\]/gi, '')
      .trim();
    const match = cleaned.match(/\[(.*)\]\s*$/);
    if (!match?.[1]) return;

    match[1]
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean)
      .forEach((part) => {
        const qtyMatch = part.match(/^(\d+)x\s+(.+)$/i);
        const qty = qtyMatch ? Math.max(1, parseInt(qtyMatch[1], 10)) : 1;
        const itemName = (qtyMatch ? qtyMatch[2] : part).trim().toLowerCase();
        if (!itemName) return;
        soldByName[itemName] = (soldByName[itemName] || 0) + qty;
      });
  });

  return soldByName;
};