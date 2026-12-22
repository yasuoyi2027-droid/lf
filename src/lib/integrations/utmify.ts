import 'server-only';
import { after } from 'next/server';
import { and, asc, eq, sql } from 'drizzle-orm';
import { db, schema } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { loadIntegration } from './config';
import { apiOverride } from '@/lib/env';

// UTMify sales API: https://docs.utmify.com.br/envio-de-vendas
// POST https://api.utmify.com.br/api-credentials/orders, header x-api-token. One call per status change of the order.
// Fire-and-forget: never blocks or breaks the checkout; each attempt is recorded in order_events (type 'utmify').
export type UtmifyStatus = 'waiting_payment' | 'paid' | 'refused' | 'refunded' | 'chargedback';

const ENDPOINT = () => apiOverride(process.env.UTMIFY_API_URL, 'https://api.utmify.com.br/api-credentials/orders');
/** UTC "YYYY-MM-DD HH:MM:SS" */
const utc = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 19).replace('T', ' ') : null);

export async function buildUtmifyPayload(orderId: number, status: UtmifyStatus, _extra: { ip?: string | null } = {}) {
  const [o] = await db.select().from(schema.orders).where(eq(schema.orders.id, orderId)).limit(1);
  if (!o) return null;
  const items = await db.select().from(schema.orderItems).where(eq(schema.orderItems.orderId, orderId)).orderBy(asc(schema.orderItems.id));
  const { values } = await loadIntegration('utmify');
  const platform = values.platform || (await getSettings()).store.name || 'Loja';
  const u = o.utm ?? {};
  const now = new Date();
  return {
    orderId: String(o.number),
    platform,
    paymentMethod: o.paymentMethod,
    status,
    createdAt: utc(o.createdAt),
    approvedDate: status === 'waiting_payment' || status === 'refused' ? null : utc(o.paidAt ?? (status === 'paid' ? now : null)),
    refundedAt: status === 'refunded' || status === 'chargedback' ? utc(o.cancelledAt ?? now) : null,
    // LGPD (minimum necessary): UTMify requires name + e-mail; phone/document are optional (null) and the IP is not sent.
    customer: {
      name: (o.name || '').trim().split(/\s+/)[0] || 'Cliente', email: o.email, phone: null,
      document: null, // the CPF never leaves our server for tracking purposes
      country: 'BR',
    },
    products: items.map(i => ({
      id: String(i.variantId ?? i.productId ?? i.id), name: i.variantTitle ? `${i.title} (${i.variantTitle})` : i.title,
      planId: null, planName: null, quantity: i.quantity, priceInCents: i.priceCents,
    })),
    trackingParameters: {
      src: u.src ?? null, sck: u.sck ?? null, utm_source: u.source ?? null, utm_campaign: u.campaign ?? null,
      utm_medium: u.medium ?? null, utm_content: u.content ?? null, utm_term: u.term ?? null,
    },
    commission: { totalPriceInCents: o.totalCents, gatewayFeeInCents: 0, userCommissionInCents: o.totalCents },
    isTest: o.paymentProvider === 'simulated',
  };
}

/** Sends one status to UTMify now. Never throws. Skips when UTMify is not configured or this status was already sent. */
export async function sendUtmifyOrder(orderId: number, status: UtmifyStatus, extra: { ip?: string | null } = {}): Promise<{ ok: boolean; skipped?: string }> {
  try {
    const it = await loadIntegration('utmify');
    if (!it.configured) return { ok: false, skipped: 'not_configured' };
    const [dup] = await db.select({ id: schema.orderEvents.id }).from(schema.orderEvents)
      .where(and(eq(schema.orderEvents.orderId, orderId), eq(schema.orderEvents.type, 'utmify'), sql`${schema.orderEvents.data}->>'status' = ${status}`, sql`(${schema.orderEvents.data}->>'ok')::boolean`))
      .limit(1);
    if (dup) return { ok: true, skipped: 'already_sent' };
    const payload = await buildUtmifyPayload(orderId, status, extra);
    if (!payload) return { ok: false, skipped: 'no_order' };
    let ok = false;
    let detail = '';
    try {
      const res = await fetch(ENDPOINT(), {
        method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(10_000),
        headers: { 'Content-Type': 'application/json', 'x-api-token': it.values.apiToken },
        body: JSON.stringify(payload),
      });
      ok = res.ok;
      detail = ok ? '' : `HTTP ${res.status} ${(await res.text().catch(() => '')).slice(0, 200)}`;
    } catch (e) { detail = e instanceof Error ? e.message : String(e); }
    await db.insert(schema.orderEvents).values({
      orderId, type: 'utmify', actor: 'system',
      message: ok ? `UTMify: venda enviada (${status})` : `UTMify: falha ao enviar (${status}): ${detail}`,
      data: { status, ok, ...(ok ? {} : { error: detail }) },
    });
    return { ok };
  } catch (e) {
    console.error('[utmify]', orderId, status, e);
    return { ok: false };
  }
}

/** Queue the UTMify call after the response (inline when outside a request: cron, scripts). */
export function queueUtmify(orderId: number, status: UtmifyStatus, extra: { ip?: string | null } = {}): void {
  const run = () => sendUtmifyOrder(orderId, status, extra).then(() => undefined);
  try { after(run); } catch { void run(); }
}
