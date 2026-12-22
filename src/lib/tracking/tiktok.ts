import 'server-only';
import { apiBase, type TrackingConfig } from './config';
import { clean, tiktokUserHashes } from './hash';
import { fetchWithRetry } from './http';
import type { SendResult, ServerEvent, TrackEvent } from './types';

// TikTok Events API 2.0: POST https://business-api.tiktok.com/open_api/v1.3/event/track/ (header Access-Token)
// Dedup with the browser pixel: same event + event_id (ttq.track(name, data, { event_id })).
// "Purchase" is the current standard event name (CompletePayment is the legacy alias, still accepted).
// Docs: https://business-api.tiktok.com/portal/docs?id=1771100865818625

export const TIKTOK_EVENT: Record<TrackEvent, string | null> = {
  PageView: null, // ttq.page() in the browser only: TikTok has no standard server-side page view
  ViewContent: 'ViewContent', AddToCart: 'AddToCart', InitiateCheckout: 'InitiateCheckout', AddPaymentInfo: 'AddPaymentInfo', Purchase: 'Purchase',
};

export function buildTiktokEvent(e: ServerEvent) {
  const d = e.data;
  const items = d.items ?? [];
  return clean({
    event: TIKTOK_EVENT[e.event] ?? e.event,
    event_time: e.eventTime,
    event_id: e.eventId,
    user: clean({
      ...(e.customer ? tiktokUserHashes(e.customer) : {}),
      ttp: e.ctx.ttp, ttclid: e.ctx.ttclid, ip: e.ctx.ip, user_agent: e.ctx.userAgent,
    }),
    page: clean({ url: e.ctx.eventSourceUrl, referrer: e.ctx.referrer }),
    properties: clean({
      currency: d.currency ?? 'BRL',
      value: d.valueCents != null ? Math.round(d.valueCents) / 100 : undefined,
      content_type: items.length ? 'product' : undefined,
      contents: items.length ? items.map(i => clean({ content_id: i.id, content_name: i.name, quantity: i.quantity, price: i.priceCents != null ? i.priceCents / 100 : undefined })) : undefined,
      order_id: d.orderNumber != null ? String(d.orderNumber) : undefined,
    }),
  });
}

export async function sendTiktok(cfg: NonNullable<TrackingConfig['tiktok']>, events: ServerEvent[], opts: { testCode?: string } = {}): Promise<SendResult> {
  if (!cfg.accessToken) return { ok: false, skipped: true, message: 'Events API sem token (só o pixel do navegador está ativo).' };
  const list = events.filter(e => TIKTOK_EVENT[e.event]);
  if (!list.length) return { ok: true, skipped: true, message: 'Evento só no navegador.' };
  const testCode = opts.testCode ?? cfg.testEventCode;
  const body = clean({ event_source: 'web', event_source_id: cfg.pixelCode, test_event_code: testCode, data: list.map(buildTiktokEvent) });
  const r = await fetchWithRetry(`${apiBase('tiktok')}/open_api/v1.3/event/track/`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'Access-Token': cfg.accessToken }, body: JSON.stringify(body),
  });
  let code: number | undefined, message = '';
  try { const j = JSON.parse(r.body) as { code?: number; message?: string }; code = j.code; message = j.message ?? ''; } catch { /* ignore */ }
  if (r.status >= 200 && r.status < 300 && code === 0) {
    return { ok: true, status: r.status, attempts: r.attempts, message: `TikTok recebeu ${list.length} evento(s)${testCode ? ' (modo teste)' : ''}.` };
  }
  const auth = code === 40001 || code === 40100 || code === 40105 || /access[_ ]?token|auth/i.test(message);
  return {
    ok: false, status: r.status, attempts: r.attempts,
    message: (auth ? 'TikTok recusou o token. Gere um novo nas configurações do pixel.' : `TikTok recusou: ${message || r.error || `HTTP ${r.status}`}${code ? ` (código ${code})` : ''}`).slice(0, 300),
  };
}
