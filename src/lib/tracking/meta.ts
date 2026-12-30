import 'server-only';
import { apiBase, META_GRAPH_VERSION, type TrackingConfig } from './config';
import { clean, metaUserHashes } from './hash';
import { fetchWithRetry } from './http';
import type { SendResult, ServerEvent } from './types';

// Meta Conversions API: POST https://graph.facebook.com/<version>/<pixel_id>/events
// Dedup with the browser pixel: same event_name + event_id (fbq('track', name, data, { eventID })).
// Docs: https://developers.facebook.com/docs/marketing-api/conversions-api/using-the-api

export function buildMetaEvent(e: ServerEvent) {
  const d = e.data;
  const items = d.items ?? [];
  const user = clean({
    ...(e.customer ? metaUserHashes(e.customer) : {}),
    client_ip_address: e.ctx.ip,
    client_user_agent: e.ctx.userAgent,
    fbp: e.ctx.fbp,
    fbc: e.ctx.fbc,
  });
  const custom = e.event === 'PageView' ? undefined : clean({
    currency: d.currency ?? 'BRL',
    value: d.valueCents != null ? Math.round(d.valueCents) / 100 : undefined,
    content_type: items.length ? 'product' : undefined,
    content_ids: items.length ? items.map(i => i.id) : undefined,
    contents: items.length ? items.map(i => clean({ id: i.id, quantity: i.quantity, item_price: i.priceCents != null ? i.priceCents / 100 : undefined })) : undefined,
    content_name: items.length === 1 ? items[0].name : undefined,
    num_items: e.event === 'InitiateCheckout' || e.event === 'Purchase' ? items.reduce((n, i) => n + i.quantity, 0) : undefined,
    order_id: d.orderNumber != null ? String(d.orderNumber) : undefined,
  });
  return clean({
    event_name: e.event,
    event_time: e.eventTime,
    event_id: e.eventId,
    action_source: 'website',
    event_source_url: e.ctx.eventSourceUrl,
    user_data: user,
    custom_data: custom,
  });
}

export async function sendMeta(cfg: NonNullable<TrackingConfig['meta']>, events: ServerEvent[], opts: { testCode?: string } = {}): Promise<SendResult> {
  if (!cfg.accessToken) return { ok: false, skipped: true, message: 'API de Conversões sem token (só o pixel do navegador está ativo).' };
  const testCode = opts.testCode ?? cfg.testEventCode;
  const body = clean({ data: events.map(buildMetaEvent), test_event_code: testCode, access_token: cfg.accessToken });
  const url = `${apiBase('meta')}/${META_GRAPH_VERSION}/${encodeURIComponent(cfg.pixelId)}/events`;
  const r = await fetchWithRetry(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (r.status >= 200 && r.status < 300) {
    let received: number | undefined;
    try { received = (JSON.parse(r.body) as { events_received?: number }).events_received; } catch { /* ignore */ }
    return { ok: true, status: r.status, attempts: r.attempts, message: `Meta recebeu ${received ?? events.length} evento(s)${testCode ? ' (modo teste)' : ''}.` };
  }
  let msg = r.error ?? `HTTP ${r.status}`;
  try {
    const err = (JSON.parse(r.body) as { error?: { message?: string; code?: number; error_user_msg?: string } }).error;
    if (err) msg = err.code === 190 ? 'Token inválido ou expirado. Gere um novo no Gerenciador de Eventos.' : (err.error_user_msg || err.message || msg);
  } catch { /* not json */ }
  return { ok: false, status: r.status, attempts: r.attempts, message: `Meta recusou: ${msg}`.slice(0, 300) };
}

/** Checks token + pixel without creating an event (GET /<pixel_id>?fields=id,name). */
export async function checkMeta(cfg: NonNullable<TrackingConfig['meta']>): Promise<SendResult> {
  if (!cfg.accessToken) return { ok: false, message: 'Falta o token da API de Conversões.' };
  const url = `${apiBase('meta')}/${META_GRAPH_VERSION}/${encodeURIComponent(cfg.pixelId)}?fields=id,name`;
  const r = await fetchWithRetry(url, { headers: { Authorization: `Bearer ${cfg.accessToken}` } }, { attempts: 1 });
  if (r.status === 200) {
    let name = '';
    try { name = (JSON.parse(r.body) as { name?: string }).name ?? ''; } catch { /* ignore */ }
    return { ok: true, status: 200, message: `Conectado ao pixel${name ? ` "${name}"` : ''}.` };
  }
  // Token made in the Events Manager can send but cannot read the pixel. An empty send creates no event:
  // Meta only complains about the empty list after accepting the token for this pixel.
  if (/Missing Permission/i.test(r.body ?? '')) {
    const s = await fetchWithRetry(`${apiBase('meta')}/${META_GRAPH_VERSION}/${encodeURIComponent(cfg.pixelId)}/events`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data: [], access_token: cfg.accessToken }) }, { attempts: 1 });
    if (/data must be non-empty/i.test(s.body ?? '')) return { ok: true, status: 200, message: 'Conectado: a Meta aceita o token para este pixel.' };
  }
  return { ok: false, status: r.status, message: r.status === 0 ? (r.error === 'tempo esgotado' ? 'A Meta não respondeu a tempo. Tente de novo.' : 'Não foi possível falar com a Meta (sem conexão). Tente de novo.') : 'A Meta recusou o token ou o ID do pixel. Confira os dois.' };
}
