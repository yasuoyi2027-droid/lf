import 'server-only';
import { randomInt } from 'node:crypto';
import { apiBase, type TrackingConfig } from './config';
import { clean, googleUserData } from './hash';
import { fetchWithRetry } from './http';
import type { SendResult, ServerEvent, TrackEvent } from './types';

// Google Analytics 4 Measurement Protocol: POST https://www.google-analytics.com/mp/collect?measurement_id=G-…&api_secret=…
// Server side we send ONLY the purchase: GA4 deduplicates purchases by transaction_id, while page_view/view_item/add_to_cart
// sent twice (gtag + MP) would be counted twice. Google Ads gets the purchase from gtag (conversion + enhanced conversions)
// and, for purchases confirmed later by webhook (Pix/boleto), by importing the GA4 "purchase" key event into Google Ads.
// Docs: https://developers.google.com/analytics/devguides/collection/protocol/ga4

export const GA4_EVENT: Record<TrackEvent, string> = {
  PageView: 'page_view', ViewContent: 'view_item', AddToCart: 'add_to_cart', InitiateCheckout: 'begin_checkout', AddPaymentInfo: 'add_payment_info', Purchase: 'purchase',
};
export const GOOGLE_SERVER_EVENTS: TrackEvent[] = ['Purchase'];

/** A GA-like client id when the _ga cookie is missing (ad blocker / no consent): random.timestamp */
export const syntheticClientId = () => `${randomInt(1_000_000_000, 2_147_483_647)}.${Math.floor(Date.now() / 1000)}`;

export function buildGa4Body(e: ServerEvent, opts: { debug?: boolean; name?: string } = {}) {
  const d = e.data;
  const granted = e.ctx.consent === 'accepted';
  const items = (d.items ?? []).map(i => clean({ item_id: i.id, item_name: i.name, price: i.priceCents != null ? i.priceCents / 100 : undefined, quantity: i.quantity }));
  return clean({
    client_id: e.ctx.gaClientId || syntheticClientId(),
    timestamp_micros: e.eventTime * 1_000_000,
    consent: { ad_user_data: granted ? 'GRANTED' : 'DENIED', ad_personalization: granted ? 'GRANTED' : 'DENIED' },
    user_data: e.customer && granted ? clean(googleUserData(e.customer)) : undefined,
    ip_override: e.ctx.ip,
    events: [{
      name: opts.name ?? GA4_EVENT[e.event],
      params: clean({
        currency: d.currency ?? 'BRL',
        value: d.valueCents != null ? Math.round(d.valueCents) / 100 : undefined,
        transaction_id: d.orderNumber != null ? String(d.orderNumber) : undefined,
        payment_type: d.paymentType,
        items: items.length ? items : undefined,
        session_id: e.ctx.gaSessionId,
        engagement_time_msec: 1,
        page_location: e.ctx.eventSourceUrl,
        event_id: e.eventId,
        debug_mode: opts.debug ? true : undefined,
      }),
    }],
  });
}

export async function sendGoogle(cfg: NonNullable<TrackingConfig['google']>, events: ServerEvent[], opts: { debug?: boolean; name?: string } = {}): Promise<SendResult> {
  if (!cfg.ga4Id || !cfg.apiSecret) return { ok: false, skipped: true, message: 'GA4 sem chave secreta da API (só o gtag do navegador está ativo).' };
  const list = opts.name ? events : events.filter(e => GOOGLE_SERVER_EVENTS.includes(e.event));
  if (!list.length) return { ok: true, skipped: true, message: 'Evento só no navegador.' };
  const qs = `measurement_id=${encodeURIComponent(cfg.ga4Id)}&api_secret=${encodeURIComponent(cfg.apiSecret)}`;
  let attempts = 0;
  for (const e of list) {
    const r = await fetchWithRetry(`${apiBase('ga')}/mp/collect?${qs}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(buildGa4Body(e, opts)) });
    attempts += r.attempts;
    if (r.status < 200 || r.status >= 300) return { ok: false, status: r.status, attempts, message: `Google recusou: ${r.error ?? `HTTP ${r.status}`}` };
  }
  return { ok: true, status: 204, attempts, message: `GA4 recebeu ${list.length} evento(s).` };
}

/** Validation server (/debug/mp/collect): checks the payload format; the api_secret itself cannot be validated by Google. */
export async function validateGoogle(cfg: NonNullable<TrackingConfig['google']>, e: ServerEvent): Promise<SendResult> {
  if (!cfg.ga4Id || !cfg.apiSecret) return { ok: false, message: 'Preencha o ID da métrica (G-…) e a chave secreta da API.' };
  const qs = `measurement_id=${encodeURIComponent(cfg.ga4Id)}&api_secret=${encodeURIComponent(cfg.apiSecret)}`;
  const r = await fetchWithRetry(`${apiBase('ga')}/debug/mp/collect?${qs}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(buildGa4Body(e, { name: 'lf_teste' })) }, { attempts: 1 });
  if (r.status !== 200) return { ok: false, status: r.status, message: r.status === 0 ? (r.error === 'tempo esgotado' ? 'O Google não respondeu a tempo. Tente de novo.' : 'Não foi possível falar com o Google (sem conexão). Tente de novo.') : `Google respondeu HTTP ${r.status}.` };
  try {
    const msgs = (JSON.parse(r.body) as { validationMessages?: { description?: string }[] }).validationMessages ?? [];
    if (msgs.length) return { ok: false, status: 200, message: `Google apontou: ${msgs.map(m => m.description).join('; ')}`.slice(0, 300) };
  } catch { /* ignore */ }
  return { ok: true, status: 200, message: 'Formato aceito pelo Google.' };
}
