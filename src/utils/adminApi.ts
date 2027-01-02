const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000').replace(/\/$/, '');

async function requestJson(url: string, options: RequestInit) {
  const res = await fetch(url, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(body?.error || `Request failed (${res.status})`);
  }
  return body;
}

export interface AdminFetchOptions {
  select?: string;
  order?: string;
  eq?: string;
  neq?: string;
  limit?: number;
}

export async function adminFetchTable<T = any>(
  table: string,
  opts: AdminFetchOptions = {}
): Promise<T[]> {
  const params = new URLSearchParams();
  if (opts.select) params.set('select', opts.select);
  if (opts.order) params.set('order', opts.order);
  if (opts.eq) params.set('eq', opts.eq);
  if (opts.neq) params.set('neq', opts.neq);
  if (opts.limit) params.set('limit', String(opts.limit));
  const qs = params.toString();
  const url = `${API_BASE_URL}/api/admin/table/${encodeURIComponent(table)}${qs ? `?${qs}` : ''}`;
  const res = await requestJson(url, { method: 'GET' });
  return Array.isArray(res?.data) ? (res.data as T[]) : [];
}

export async function adminInsert<T = any>(table: string, payload: Record<string, any> | Record<string, any>[]) {
  const res = await requestJson(`${API_BASE_URL}/api/admin/table/${encodeURIComponent(table)}`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res?.data as T;
}

export async function adminUpdate<T = any>(table: string, id: number | string, updates: Record<string, any>) {
  const res = await requestJson(`${API_BASE_URL}/api/admin/table/${encodeURIComponent(table)}`, {
    method: 'PATCH',
    body: JSON.stringify({ id, updates }),
  });
  return res?.data as T;
}

export async function adminDelete(table: string, id: number | string, reason?: string) {
  return requestJson(`${API_BASE_URL}/api/admin/table/${encodeURIComponent(table)}`, {
    method: 'DELETE',
    body: JSON.stringify(reason ? { id, reason } : { id }),
  });
}