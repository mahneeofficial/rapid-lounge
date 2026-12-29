import express from 'express';
import axios from 'axios';
import {
  SUPABASE_URL,
  SUPABASE_SERVICE_ROLE_KEY,
  TILL_NUMBER,
  sbHeaders,
  formatPhoneNumber,
  isValidKenyanMpesaPhone,
  maskPhone,
} from '../config.js';
import { orderLimiter, pushAuditLog } from '../store.js';
import { resolveVerifiedAmount, requireStaffAuth, requireAdminSession } from '../middleware.js';

const router = express.Router();
const smallJson = express.json({ limit: '64kb' });
const HIGH_VALUE_TAB_THRESHOLD = 5000;

const ensureSupabase = (res) => {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    res.status(503).json({ error: 'Database credentials missing on server.' });
    return false;
  }
  return true;
};

async function fetchPromoDiscountPercent(rawCode) {
  const code = String(rawCode || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (!code) return { code: null, discountPercent: 0 };

  const { data } = await axios.get(
    `${SUPABASE_URL}/rest/v1/promo_codes?code=eq.${encodeURIComponent(code)}&active=eq.true&limit=1`,
    { headers: sbHeaders(), timeout: 8000 }
  );
  const row = Array.isArray(data) ? data[0] : null;
  if (!row) return { error: 'Promo code not found or inactive.' };
  if (row.expires_at && new Date(row.expires_at).getTime() < Date.now()) {
    return { error: 'This promo code has expired.' };
  }
  return { code: row.code, discountPercent: Number(row.discount_percent || 0) };
}

async function fetchAuthoritativeMenuItems(items) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('At least one item is required.');
  }

  const { data } = await axios.get(
    `${SUPABASE_URL}/rest/v1/menu_items?select=id,name,price&limit=500`,
    { headers: sbHeaders(), timeout: 8000 }
  );
  const catalog = Array.isArray(data) ? data : [];
  const byId = new Map(catalog.map((m) => [String(m.id), m]));

  const verifiedItems = [];
  let addedTotal = 0;

  for (const raw of items) {
    const qty = Math.max(1, Math.min(50, Math.round(Number(raw?.qty || 1))));
    const found = raw?.id !== undefined ? byId.get(String(raw.id)) : null;
    if (!found) {
      throw new Error(`Unknown menu item (${String(raw?.name || raw?.id || 'item').slice(0, 40)}).`);
    }
    const unitPrice = Math.round(Number(found.price || 0));
    if (!Number.isFinite(unitPrice) || unitPrice < 1) {
      throw new Error(`Invalid server price for ${found.name}.`);
    }
    verifiedItems.push({
      id: found.id,
      name: String(found.name || 'Item').slice(0, 80),
      qty,
      price: unitPrice,
    });
    addedTotal += qty * unitPrice;
  }

  return { verifiedItems, addedTotal };
}

// 1. Validate Promo / Loyalty Code server-side
router.post('/api/promo/validate', orderLimiter, smallJson, async (req, res) => {
  if (!ensureSupabase(res)) return;
  const code = String(req.body?.code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (!code) return res.status(400).json({ error: 'Enter a promo code.' });

  try {
    const result = await fetchPromoDiscountPercent(code);
    if (result.error) return res.status(404).json({ error: result.error });
    res.json({
      ok: true,
      code: result.code,
      discountPercent: result.discountPercent,
    });
  } catch (error) {
    console.error('Promo Validate Error:', error.response?.data || error.message);
    res.status(500).json({ error: 'Could not validate promo code.' });
  }
});

// 2. Manual Till 1815773 Receipt Fallback (blocks duplicate receipts + verifies real prices)
router.post('/api/orders/manual-till', orderLimiter, smallJson, async (req, res) => {
  if (!ensureSupabase(res)) return;
  const receiptCode = String(req.body?.receiptCode || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  const tableNumber = String(req.body?.tableNumber || 'Main Floor').trim().slice(0, 40);
  const customerName = String(req.body?.customerName || 'Guest').trim().slice(0, 60);
  const phone = String(req.body?.phone || '').trim().slice(0, 20);
  const tipAmount = Math.max(0, Math.min(50000, Math.round(Number(req.body?.tipAmount || 0))));

  if (receiptCode.length < 8 || receiptCode.length > 14) {
    return res.status(400).json({ error: 'Enter a valid M-Pesa SMS receipt code (e.g. UA82K19X0P).' });
  }

  let verifiedBaseTotal;
  let appliedPromo = { code: null, discountPercent: 0 };

  try {
    verifiedBaseTotal = await resolveVerifiedAmount({
      cartItems: req.body?.cartItems,
      unitBooking: req.body?.unitBooking,
    });

    if (req.body?.promoCode) {
      const promo = await fetchPromoDiscountPercent(req.body.promoCode);
      if (promo.error) return res.status(400).json({ error: promo.error });
      appliedPromo = promo;
    }
  } catch (err) {
    return res.status(400).json({ error: err.message || 'Could not verify order items on server.' });
  }

  const discountAmount = Math.round((verifiedBaseTotal * appliedPromo.discountPercent) / 100);
  const totalAmount = Math.max(1, verifiedBaseTotal - discountAmount) + tipAmount;
  const ticketCode = `RL-TILL-${Math.floor(100000 + Math.random() * 900000)}`;

  try {
    await axios.post(
      `${SUPABASE_URL}/rest/v1/used_mpesa_receipts`,
      {
        receipt_code: receiptCode,
        ticket_code: ticketCode,
        expected_amount: totalAmount,
        source: 'manual_till',
        status: 'pending_verification',
      },
      { headers: sbHeaders(), timeout: 8000 }
    );
  } catch (err) {
    const status = err.response?.status;
    const pgCode = err.response?.data?.code;
    if (status === 409 || pgCode === '23505') {
      pushAuditLog({
        event: 'DUPLICATE_RECEIPT_BLOCKED',
        receiptCode,
        tableNumber,
        ip: req.ip,
        timestamp: new Date().toISOString(),
      });
      return res.status(409).json({
        error: `Receipt code ${receiptCode} has ALREADY been used. Each receipt can only be redeemed once.`,
      });
    }
    console.error('Receipt Claim Error:', err.response?.data || err.message);
    return res.status(500).json({ error: 'Could not verify receipt uniqueness right now.' });
  }

  try {
    const promoNote = appliedPromo.code ? ` [${appliedPromo.code} -${appliedPromo.discountPercent}%]` : '';
    const tipNote = tipAmount > 0 ? ` + Tip KES ${tipAmount}` : '';
    await axios.post(
      `${SUPABASE_URL}/rest/v1/orders`,
      {
        ticket_code: ticketCode,
        customer_name: customerName,
        phone,
        unit_booked: tableNumber,
        total_amount: totalAmount,
        status: `MANUAL TILL ${TILL_NUMBER} [${receiptCode}]${promoNote}${tipNote} — Verify SMS & Amount`,
        is_redeemed: false,
      },
      { headers: sbHeaders(), timeout: 10000 }
    );
    pushAuditLog({
      event: 'MANUAL_TILL_ORDER',
      ticketCode,
      receiptCode,
      totalAmount,
      tipAmount,
      promoCode: appliedPromo.code,
      timestamp: new Date().toISOString(),
    });
    res.json({ ok: true, ticketCode, receiptCode, total: totalAmount });
  } catch (error) {
    console.error('Manual Till Error:', error.response?.data || error.message);
    res.status(500).json({ error: 'Could not submit manual till receipt.' });
  }
});

// 3. Open Table Tab — Get open tab
router.get('/api/tabs/:tableCode', orderLimiter, async (req, res) => {
  if (!ensureSupabase(res)) return;
  const tableCode = String(req.params.tableCode || '').trim().toUpperCase().slice(0, 24);
  if (!tableCode) return res.status(400).json({ error: 'Table code is required.' });

  try {
    const { data } = await axios.get(
      `${SUPABASE_URL}/rest/v1/table_tabs?table_code=eq.${encodeURIComponent(tableCode)}&status=eq.open&limit=1`,
      { headers: sbHeaders(), timeout: 8000 }
    );
    const tab = Array.isArray(data) ? data[0] : null;
    if (!tab) {
      return res.json({
        ok: false,
        tab: null,
        error: 'No open tab found for that table.',
      });
    }
    res.json({
      ok: true,
      tab: {
        ...tab,
        phone: tab.phone ? maskPhone(tab.phone) : '',
      },
    });
  } catch (error) {
    console.error('Tab Lookup Error:', error.response?.data || error.message);
    res.status(500).json({ error: 'Could not load table tab.' });
  }
});

// 4. Open Table Tab — Add items with server-verified prices + valid phone
router.post('/api/tabs/add', orderLimiter, smallJson, async (req, res) => {
  if (!ensureSupabase(res)) return;
  const tableCode = String(req.body?.tableCode || '').trim().toUpperCase().slice(0, 24);
  const customerName = String(req.body?.customerName || 'Guest').trim().slice(0, 60);
  const formattedPhone = formatPhoneNumber(req.body?.phone || '');
  const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];

  if (!tableCode || rawItems.length === 0) {
    return res.status(400).json({ error: 'Table code and at least one item are required.' });
  }
  if (!isValidKenyanMpesaPhone(formattedPhone)) {
    return res.status(400).json({ error: 'A valid Kenyan phone number (07XX / 01XX) is required to open a table tab.' });
  }

  let verifiedItems;
  let addedTotal;
  try {
    const result = await fetchAuthoritativeMenuItems(rawItems);
    verifiedItems = result.verifiedItems;
    addedTotal = result.addedTotal;
  } catch (err) {
    return res.status(400).json({ error: err.message || 'Could not verify menu item prices.' });
  }

  try {
    const { data: existingRows } = await axios.get(
      `${SUPABASE_URL}/rest/v1/table_tabs?table_code=eq.${encodeURIComponent(tableCode)}&status=eq.open&limit=1`,
      { headers: sbHeaders(), timeout: 8000 }
    );
    const existing = Array.isArray(existingRows) ? existingRows[0] : null;

    if (existing) {
      const mergedItems = [...(Array.isArray(existing.items) ? existing.items : []), ...verifiedItems];
      const nextSubtotal = Number(existing.subtotal || 0) + addedTotal;
      const { data: updated } = await axios.patch(
        `${SUPABASE_URL}/rest/v1/table_tabs?id=eq.${existing.id}`,
        {
          items: mergedItems,
          subtotal: nextSubtotal,
          updated_at: new Date().toISOString(),
        },
        { headers: { ...sbHeaders(), Prefer: 'return=representation' }, timeout: 8000 }
      );
      pushAuditLog({
        event: 'TAB_ITEMS_ADDED',
        tableCode,
        addedTotal,
        nextSubtotal,
        timestamp: new Date().toISOString(),
      });
      return res.json({
        ok: true,
        requiresWaiterCheck: nextSubtotal >= HIGH_VALUE_TAB_THRESHOLD,
        tab: Array.isArray(updated) ? updated[0] : existing,
      });
    }

    const { data: created } = await axios.post(
      `${SUPABASE_URL}/rest/v1/table_tabs`,
      {
        table_code: tableCode,
        customer_name: customerName,
        phone: formattedPhone,
        items: verifiedItems,
        subtotal: addedTotal,
        status: 'open',
      },
      { headers: { ...sbHeaders(), Prefer: 'return=representation' }, timeout: 8000 }
    );
    pushAuditLog({
      event: 'TAB_OPENED',
      tableCode,
      subtotal: addedTotal,
      maskedPhone: maskPhone(formattedPhone),
      timestamp: new Date().toISOString(),
    });
    res.json({
      ok: true,
      requiresWaiterCheck: addedTotal >= HIGH_VALUE_TAB_THRESHOLD,
      tab: Array.isArray(created) ? created[0] : null,
    });
  } catch (error) {
    console.error('Tab Add Error:', error.response?.data || error.message);
    res.status(500).json({ error: 'Could not update table tab.' });
  }
});

// 5. Staff: list open tabs
router.get('/api/staff/tabs', requireStaffAuth, async (req, res) => {
  if (!ensureSupabase(res)) return;
  try {
    const { data } = await axios.get(
      `${SUPABASE_URL}/rest/v1/table_tabs?status=eq.open&order=updated_at.desc&limit=50`,
      { headers: sbHeaders(), timeout: 8000 }
    );
    res.json({ data: Array.isArray(data) ? data : [] });
  } catch (error) {
    console.error('Staff Tabs Error:', error.response?.data || error.message);
    res.status(500).json({ error: 'Could not load open table tabs.' });
  }
});

// 6. Admin: list all table tabs
router.get('/api/admin/tabs', requireAdminSession, async (req, res) => {
  if (!ensureSupabase(res)) return;
  try {
    const { data } = await axios.get(
      `${SUPABASE_URL}/rest/v1/table_tabs?order=updated_at.desc&limit=100`,
      { headers: sbHeaders(), timeout: 8000 }
    );
    res.json({ data: Array.isArray(data) ? data : [] });
  } catch (error) {
    console.error('Admin Tabs Error:', error.response?.data || error.message);
    res.status(500).json({ error: 'Could not load table tabs.' });
  }
});

// 7. Admin-only: void or force-close a tab
router.patch('/api/admin/tabs/:id/status', requireAdminSession, smallJson, async (req, res) => {
  if (!ensureSupabase(res)) return;
  const id = String(req.params.id || '').trim();
  const nextStatus = String(req.body?.status || '').trim().toLowerCase();
  if (!['closed', 'voided', 'paid'].includes(nextStatus)) {
    return res.status(400).json({ error: 'Status must be closed, voided, or paid.' });
  }

  try {
    const { data } = await axios.patch(
      `${SUPABASE_URL}/rest/v1/table_tabs?id=eq.${encodeURIComponent(id)}`,
      { status: nextStatus, updated_at: new Date().toISOString() },
      { headers: { ...sbHeaders(), Prefer: 'return=representation' }, timeout: 8000 }
    );
    pushAuditLog({
      event: 'ADMIN_TAB_STATUS_CHANGE',
      tabId: id,
      status: nextStatus,
      admin: req.admin?.username || 'admin',
      timestamp: new Date().toISOString(),
    });
    res.json({ ok: true, tab: Array.isArray(data) ? data[0] : null });
  } catch (error) {
    console.error('Admin Tab Status Error:', error.response?.data || error.message);
    res.status(500).json({ error: 'Could not update tab status.' });
  }
});

// 8. Admin-only: transfer an open tab to another table, or merge into its existing open tab
router.patch('/api/admin/tabs/:id/transfer', requireAdminSession, smallJson, async (req, res) => {
  if (!ensureSupabase(res)) return;
  const id = String(req.params.id || '').trim();
  const targetTable = String(req.body?.targetTableCode || '').trim().toUpperCase().slice(0, 24);
  if (!id || !targetTable) {
    return res.status(400).json({ error: 'Target table code is required.' });
  }

  try {
    const { data: sourceRows } = await axios.get(
      `${SUPABASE_URL}/rest/v1/table_tabs?id=eq.${encodeURIComponent(id)}&status=eq.open&limit=1`,
      { headers: sbHeaders(), timeout: 8000 }
    );
    const source = Array.isArray(sourceRows) ? sourceRows[0] : null;
    if (!source) {
      return res.status(404).json({ error: 'Open source tab not found.' });
    }
    if (String(source.table_code || '').toUpperCase() === targetTable) {
      return res.status(400).json({ error: `Tab is already assigned to ${targetTable}.` });
    }

    const { data: targetRows } = await axios.get(
      `${SUPABASE_URL}/rest/v1/table_tabs?table_code=eq.${encodeURIComponent(targetTable)}&status=eq.open&limit=1`,
      { headers: sbHeaders(), timeout: 8000 }
    );
    const target = Array.isArray(targetRows) ? targetRows[0] : null;
    const nowIso = new Date().toISOString();

    if (target) {
      const mergedItems = [
        ...(Array.isArray(target.items) ? target.items : []),
        ...(Array.isArray(source.items) ? source.items : []),
      ];
      const mergedSubtotal = Number(target.subtotal || 0) + Number(source.subtotal || 0);

      await axios.patch(
        `${SUPABASE_URL}/rest/v1/table_tabs?id=eq.${encodeURIComponent(target.id)}`,
        { items: mergedItems, subtotal: mergedSubtotal, updated_at: nowIso },
        { headers: sbHeaders(), timeout: 8000 }
      );
      await axios.patch(
        `${SUPABASE_URL}/rest/v1/table_tabs?id=eq.${encodeURIComponent(source.id)}`,
        { status: 'merged', updated_at: nowIso },
        { headers: sbHeaders(), timeout: 8000 }
      );

      pushAuditLog({
        event: 'ADMIN_TAB_MERGED',
        sourceTabId: source.id,
        sourceTable: source.table_code,
        targetTabId: target.id,
        targetTable,
        mergedSubtotal,
        admin: req.admin?.username || 'admin',
        timestamp: nowIso,
      });

      return res.json({
        ok: true,
        mode: 'merged',
        message: `Merged ${source.table_code} into ${targetTable} (KES ${mergedSubtotal.toLocaleString()}).`,
      });
    }

    await axios.patch(
      `${SUPABASE_URL}/rest/v1/table_tabs?id=eq.${encodeURIComponent(source.id)}`,
      { table_code: targetTable, updated_at: nowIso },
      { headers: sbHeaders(), timeout: 8000 }
    );

    pushAuditLog({
      event: 'ADMIN_TAB_TRANSFERRED',
      tabId: source.id,
      fromTable: source.table_code,
      toTable: targetTable,
      admin: req.admin?.username || 'admin',
      timestamp: nowIso,
    });

    res.json({
      ok: true,
      mode: 'transferred',
      message: `Transferred tab #${source.id} from ${source.table_code} to ${targetTable}.`,
    });
  } catch (error) {
    console.error('Admin Tab Transfer Error:', error.response?.data || error.message);
    res.status(500).json({ error: 'Could not transfer or merge table tab.' });
  }
});

// 9. Public: Customer DJ Song Request / Shoutout (rate-limited)
router.post('/api/dj/request', orderLimiter, smallJson, async (req, res) => {
  if (!ensureSupabase(res)) return;
  const customerName = String(req.body?.customerName || '').trim().slice(0, 60);
  const tableName = String(req.body?.tableName || '').trim().slice(0, 40);
  const songOrShoutout = String(req.body?.songOrShoutout || '').trim().slice(0, 140);
  const tipAmount = Math.max(0, Math.min(50000, Math.round(Number(req.body?.tipAmount || 0))));

  if (!customerName || !songOrShoutout) {
    return res.status(400).json({ error: 'Please enter your name and song or shoutout.' });
  }

  try {
    const { data } = await axios.post(
      `${SUPABASE_URL}/rest/v1/dj_requests`,
      {
        customer_name: customerName,
        table_name: tableName,
        song_or_shoutout: songOrShoutout,
        tip_amount: tipAmount,
        status: 'Queued',
      },
      { headers: { ...sbHeaders(), Prefer: 'return=representation' }, timeout: 8000 }
    );
    res.json({ ok: true, request: Array.isArray(data) ? data[0] : null });
  } catch (error) {
    console.error('DJ Request Error:', error.response?.data || error.message);
    res.status(500).json({ error: 'Could not submit song request right now.' });
  }
});

export default router;