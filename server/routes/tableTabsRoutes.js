import express from 'express';
import axios from 'axios';
import {
  SUPABASE_URL,
  SUPABASE_SERVICE_ROLE_KEY,
  sbHeaders,
  formatPhoneNumber,
  isValidKenyanMpesaPhone,
  maskPhone,
} from '../config.js';
import { callbackResults, orderLimiter, pushAuditLog } from '../store.js';
import { requireStaffAuth, requireAdminSession } from '../middleware.js';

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

async function releaseClaimedReceipt(receiptCode) {
  if (!receiptCode || !SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) return;
  await axios
    .delete(
      `${SUPABASE_URL}/rest/v1/used_mpesa_receipts?receipt_code=eq.${encodeURIComponent(receiptCode)}`,
      { headers: sbHeaders(), timeout: 5000 }
    )
    .catch(() => {});
}

async function loadVerifiedStkRecord(cid) {
  if (callbackResults.has(cid)) return callbackResults.get(cid);
  try {
    const { data } = await axios.get(
      `${SUPABASE_URL}/rest/v1/mpesa_transactions?checkout_request_id=eq.${encodeURIComponent(cid)}&limit=1`,
      { headers: sbHeaders(), timeout: 6000 }
    );
    const row = Array.isArray(data) ? data[0] : null;
    if (!row) return null;
    return {
      status: row.status,
      expectedAmount: Number(row.expected_amount || 0),
      paidAmount: Number(row.paid_amount || 0),
      receiptNumber: row.receipt_number || null,
    };
  } catch {
    return null;
  }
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

// 1. Open Table Tab — Get open tab (phone masked)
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
    if (!tab) return res.json({ ok: false, tab: null, error: 'No open tab found for that table.' });
    res.json({ ok: true, tab: { ...tab, phone: tab.phone ? maskPhone(tab.phone) : '' } });
  } catch (error) {
    console.error('Tab Lookup Error:', error.response?.data || error.message);
    res.status(500).json({ error: 'Could not load table tab.' });
  }
});

// 2. Open Table Tab — Add items with server-verified prices + valid phone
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
        { items: mergedItems, subtotal: nextSubtotal, updated_at: new Date().toISOString() },
        { headers: { ...sbHeaders(), Prefer: 'return=representation' }, timeout: 8000 }
      );
      const saved = Array.isArray(updated) ? updated[0] : existing;
      pushAuditLog({ event: 'TAB_ITEMS_ADDED', tableCode, addedTotal, nextSubtotal, timestamp: new Date().toISOString() });
      return res.json({
        ok: true,
        requiresWaiterCheck: nextSubtotal >= HIGH_VALUE_TAB_THRESHOLD,
        tab: saved ? { ...saved, phone: saved.phone ? maskPhone(saved.phone) : '' } : null,
      });
    }

    const { data: created } = await axios.post(
      `${SUPABASE_URL}/rest/v1/table_tabs`,
      { table_code: tableCode, customer_name: customerName, phone: formattedPhone, items: verifiedItems, subtotal: addedTotal, status: 'open' },
      { headers: { ...sbHeaders(), Prefer: 'return=representation' }, timeout: 8000 }
    );
    const saved = Array.isArray(created) ? created[0] : null;
    pushAuditLog({ event: 'TAB_OPENED', tableCode, subtotal: addedTotal, maskedPhone: maskPhone(formattedPhone), timestamp: new Date().toISOString() });
    res.json({
      ok: true,
      requiresWaiterCheck: addedTotal >= HIGH_VALUE_TAB_THRESHOLD,
      tab: saved ? { ...saved, phone: saved.phone ? maskPhone(saved.phone) : '' } : null,
    });
  } catch (error) {
    console.error('Tab Add Error:', error.response?.data || error.message);
    res.status(500).json({ error: 'Could not update table tab.' });
  }
});

// 3. Customer: settle an open tab ONLY after verifying M-Pesa STK callback on the server
router.post('/api/tabs/:id/settle', orderLimiter, smallJson, async (req, res) => {
  if (!ensureSupabase(res)) return;
  const id = String(req.params.id || '').trim();
  const checkoutRequestId = String(req.body?.checkoutRequestId || '').trim().slice(0, 80);

  if (!id || !checkoutRequestId) {
    return res.status(400).json({ error: 'Tab id and checkoutRequestId are required.' });
  }

  let claimedReceipt = '';
  try {
    const { data: rows } = await axios.get(
      `${SUPABASE_URL}/rest/v1/table_tabs?id=eq.${encodeURIComponent(id)}&status=eq.open&limit=1`,
      { headers: sbHeaders(), timeout: 8000 }
    );
    const tab = Array.isArray(rows) ? rows[0] : null;
    if (!tab) return res.status(404).json({ error: 'Open tab not found or already closed.' });

    const payment = await loadVerifiedStkRecord(checkoutRequestId);
    if (!payment || payment.status !== 'paid') {
      return res.status(402).json({ error: 'Payment has not been verified by M-Pesa yet.' });
    }

    const tabSubtotal = Math.round(Number(tab.subtotal || 0));
    if (payment.paidAmount < tabSubtotal) {
      return res.status(402).json({
        error: `Verified M-Pesa amount (KES ${payment.paidAmount}) is less than the open tab total (KES ${tabSubtotal}).`,
      });
    }

    const verifiedReceipt = String(payment.receiptNumber || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '')
      .slice(0, 32);

    if (!verifiedReceipt) {
      return res.status(409).json({
        error: 'M-Pesa receipt confirmation is still arriving. Please retry in a few seconds.',
      });
    }

    try {
      await axios.post(
        `${SUPABASE_URL}/rest/v1/used_mpesa_receipts`,
        {
          receipt_code: verifiedReceipt,
          ticket_code: `TAB-${tab.id}`,
          expected_amount: tabSubtotal,
          source: 'tab_settle',
          status: 'verified',
        },
        { headers: sbHeaders(), timeout: 8000 }
      );
      claimedReceipt = verifiedReceipt;
    } catch (err) {
      if (err.response?.status === 409 || err.response?.data?.code === '23505') {
        pushAuditLog({ event: 'DUPLICATE_TAB_RECEIPT_BLOCKED', tabId: tab.id, receiptNumber: verifiedReceipt, ip: req.ip, timestamp: new Date().toISOString() });
        return res.status(409).json({ error: 'This M-Pesa receipt has already been used.' });
      }
      throw err;
    }

    const nowIso = new Date().toISOString();
    const { data: updated } = await axios.patch(
      `${SUPABASE_URL}/rest/v1/table_tabs?id=eq.${encodeURIComponent(id)}`,
      { status: 'paid', updated_at: nowIso },
      { headers: { ...sbHeaders(), Prefer: 'return=representation' }, timeout: 8000 }
    );

    pushAuditLog({ event: 'TAB_SETTLED_MPESA', tabId: tab.id, tableCode: tab.table_code, subtotal: tabSubtotal, receiptNumber: verifiedReceipt, checkoutRequestId, timestamp: nowIso });
    res.json({ ok: true, tab: Array.isArray(updated) ? updated[0] : { ...tab, status: 'paid' }, receiptNumber: verifiedReceipt });
  } catch (error) {
    if (claimedReceipt) await releaseClaimedReceipt(claimedReceipt);
    console.error('Tab Settle Error:', error.response?.data || error.message);
    res.status(500).json({ error: 'Could not close settled tab right now.' });
  }
});

// 4. Staff: list open tabs
router.get('/api/staff/tabs', requireStaffAuth, async (req, res) => {
  if (!ensureSupabase(res)) return;
  try {
    const { data } = await axios.get(`${SUPABASE_URL}/rest/v1/table_tabs?status=eq.open&order=updated_at.desc&limit=50`, { headers: sbHeaders(), timeout: 8000 });
    res.json({ data: Array.isArray(data) ? data : [] });
  } catch (error) {
    console.error('Staff Tabs Error:', error.response?.data || error.message);
    res.status(500).json({ error: 'Could not load open table tabs.' });
  }
});

// 5. Admin: list all table tabs
router.get('/api/admin/tabs', requireAdminSession, async (req, res) => {
  if (!ensureSupabase(res)) return;
  try {
    const { data } = await axios.get(`${SUPABASE_URL}/rest/v1/table_tabs?order=updated_at.desc&limit=100`, { headers: sbHeaders(), timeout: 8000 });
    res.json({ data: Array.isArray(data) ? data : [] });
  } catch (error) {
    console.error('Admin Tabs Error:', error.response?.data || error.message);
    res.status(500).json({ error: 'Could not load table tabs.' });
  }
});

// 6. Admin-only: void or force-close a tab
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
    pushAuditLog({ event: 'ADMIN_TAB_STATUS_CHANGE', tabId: id, status: nextStatus, admin: req.admin?.username || 'admin', timestamp: new Date().toISOString() });
    res.json({ ok: true, tab: Array.isArray(data) ? data[0] : null });
  } catch (error) {
    console.error('Admin Tab Status Error:', error.response?.data || error.message);
    res.status(500).json({ error: 'Could not update tab status.' });
  }
});

// 7. Admin-only: transfer or merge an open tab
router.patch('/api/admin/tabs/:id/transfer', requireAdminSession, smallJson, async (req, res) => {
  if (!ensureSupabase(res)) return;
  const id = String(req.params.id || '').trim();
  const targetTable = String(req.body?.targetTableCode || '').trim().toUpperCase().slice(0, 24);
  if (!id || !targetTable) return res.status(400).json({ error: 'Target table code is required.' });

  try {
    const { data: sourceRows } = await axios.get(`${SUPABASE_URL}/rest/v1/table_tabs?id=eq.${encodeURIComponent(id)}&status=eq.open&limit=1`, { headers: sbHeaders(), timeout: 8000 });
    const source = Array.isArray(sourceRows) ? sourceRows[0] : null;
    if (!source) return res.status(404).json({ error: 'Open source tab not found.' });
    if (String(source.table_code || '').toUpperCase() === targetTable) {
      return res.status(400).json({ error: `Tab is already assigned to ${targetTable}.` });
    }

    const { data: targetRows } = await axios.get(`${SUPABASE_URL}/rest/v1/table_tabs?table_code=eq.${encodeURIComponent(targetTable)}&status=eq.open&limit=1`, { headers: sbHeaders(), timeout: 8000 });
    const target = Array.isArray(targetRows) ? targetRows[0] : null;
    const nowIso = new Date().toISOString();

    if (target) {
      const mergedItems = [...(Array.isArray(target.items) ? target.items : []), ...(Array.isArray(source.items) ? source.items : [])];
      const mergedSubtotal = Number(target.subtotal || 0) + Number(source.subtotal || 0);
      await axios.patch(`${SUPABASE_URL}/rest/v1/table_tabs?id=eq.${encodeURIComponent(target.id)}`, { items: mergedItems, subtotal: mergedSubtotal, updated_at: nowIso }, { headers: sbHeaders(), timeout: 8000 });
      await axios.patch(`${SUPABASE_URL}/rest/v1/table_tabs?id=eq.${encodeURIComponent(source.id)}`, { status: 'merged', updated_at: nowIso }, { headers: sbHeaders(), timeout: 8000 });
      pushAuditLog({ event: 'ADMIN_TAB_MERGED', sourceTabId: source.id, sourceTable: source.table_code, targetTabId: target.id, targetTable, mergedSubtotal, admin: req.admin?.username || 'admin', timestamp: nowIso });
      return res.json({ ok: true, mode: 'merged', message: `Merged ${source.table_code} into ${targetTable} (KES ${mergedSubtotal.toLocaleString()}).` });
    }

    await axios.patch(`${SUPABASE_URL}/rest/v1/table_tabs?id=eq.${encodeURIComponent(source.id)}`, { table_code: targetTable, updated_at: nowIso }, { headers: sbHeaders(), timeout: 8000 });
    pushAuditLog({ event: 'ADMIN_TAB_TRANSFERRED', tabId: source.id, fromTable: source.table_code, toTable: targetTable, admin: req.admin?.username || 'admin', timestamp: nowIso });
    res.json({ ok: true, mode: 'transferred', message: `Transferred tab #${source.id} from ${source.table_code} to ${targetTable}.` });
  } catch (error) {
    console.error('Admin Tab Transfer Error:', error.response?.data || error.message);
    res.status(500).json({ error: 'Could not transfer or merge table tab.' });
  }
});

export default router;