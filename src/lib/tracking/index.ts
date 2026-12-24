import 'server-only';
import { after } from 'next/server';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { db, schema } from '@/lib/db';
import { isRecoveryCode } from '@/lib/checkout/revive';
import { loadTrackingConfig } from './config';
import { fromOrderTracking } from './context';
import { sendGoogle } from './google';
import { appendDeliveries, logOrderDelivery } from './log';
import { sendMeta } from './meta';
import { sendTiktok } from './tiktok';
import { PURCHASE_PATHS, scrubUrl } from './url';
import { purchaseEventId, purchasePlatforms, type BrowserContext, type Customer, type Platform, type SendResult, type ServerEvent, type TrackData, type TrackEvent, mayTrackWith } from './types';

// One dispatcher for the three conversion APIs. Every server event carries the SAME event_id the browser pixel used,
// so Meta/TikTok count it once (GA4: transaction_id). Sends run after the response (after()) and never block or throw.
//
// LGPD: server events only go out when the visitor accepted cookies (cookie lf_consent=accepted). The one exception is
// Purchase: a paid order is a completed contract, so (option "purchaseWithoutConsent", on by default) the purchase is sent
// with the order data (hashed) + IP/user agent, but WITHOUT browser identifiers (fbp/fbc/_ttp/_ga), which are only
// captured with consent. The owner can switch this off in /admin/marketing/.

export type TrackContext = {
  eventId: string;
  data?: TrackData;
  browser: BrowserContext;
  customer?: Customer;
  /** unix seconds (default: now) */
  eventTime?: number;
  /** order timeline + per-platform dedup (Purchase) */
  orderId?: number;
  /** only these platforms (dedup retries) */
  only?: Platform[];
};

export type TrackOutcome = Partial<Record<Platform, SendResult>> & { blocked?: 'consent' };

export async function trackConversion(event: TrackEvent, ctx: TrackContext): Promise<TrackOutcome> {
  const out: TrackOutcome = {};
  try {
    const cfg = await loadTrackingConfig();
    const consented = mayTrackWith(ctx.browser.consent, cfg.options.pixelWhen === 'visit');
    if (!consented && !(event === 'Purchase' && cfg.options.purchaseWithoutConsent)) return { blocked: 'consent' };
    // last line of defence: never a URL with a token (order page / review link) as event_source_url / page_location
    const site = (process.env.NEXT_PUBLIC_SITE_URL || '').replace(/\/+$/, '');
    const browserCtx: BrowserContext = {
      ...ctx.browser,
      eventSourceUrl: scrubUrl(ctx.browser.eventSourceUrl) ?? (event === 'Purchase' && site ? `${site}/checkout/` : undefined),
      referrer: scrubUrl(ctx.browser.referrer),
    };
    const se: ServerEvent = {
      event, eventId: ctx.eventId, eventTime: ctx.eventTime ?? Math.floor(Date.now() / 1000), data: ctx.data ?? {}, ctx: browserCtx,
      customer: ctx.customer,
    };
    const want = (p: Platform) => !ctx.only || ctx.only.includes(p);
    const jobs: [Platform, Promise<SendResult>][] = [];
    if (cfg.meta && want('meta')) jobs.push(['meta', sendMeta(cfg.meta, [se])]);
    if (cfg.tiktok && want('tiktok')) jobs.push(['tiktok', sendTiktok(cfg.tiktok, [se])]);
    if (cfg.google && want('google')) jobs.push(['google', sendGoogle(cfg.google, [se])]);
    const results = await Promise.all(jobs.map(async ([p, j]) => [p, await j.catch(e => ({ ok: false, message: String(e) }) as SendResult)] as const));
    const at = new Date().toISOString();
    const logs: Parameters<typeof appendDeliveries>[0] = [];
    for (const [p, r] of results) {
      out[p] = r;
      if (r.skipped) continue; // no token / browser-only event: nothing was sent
      const delivery = { at, event, eventId: ctx.eventId, ok: r.ok, message: r.message, status: r.status, attempts: r.attempts, order: ctx.data?.orderNumber };
      logs.push({ platform: p, delivery });
      if (ctx.orderId) await logOrderDelivery(ctx.orderId, p, delivery);
    }
    await appendDeliveries(logs);
  } catch (e) {
    console.error('[tracking]', event, e);
  }
  return out;
}

/** Runs after the response when inside a request; in background otherwise (scripts, cron). */
export function queueConversion(event: TrackEvent, ctx: TrackContext | (() => Promise<TrackContext | null>)): void {
  const run = async () => {
    const c = typeof ctx === 'function' ? await ctx() : ctx;
    if (c) await trackConversion(event, c);
  };
  const safe = () => run().catch(e => console.error('[tracking] fila', e));
  try { after(safe); } catch { void safe(); }
}

/* ---------------- Purchase (server side) ----------------
   Called when the Pix is created (attemptPayment) and when the order is paid (markOrderPaid). Option "purchaseWhen"
   decides whether Meta/TikTok count it at the first or at the second moment; alreadySent() keeps it to one per order. */

type Order = typeof schema.orders.$inferSelect;

export async function orderTrackData(o: Order): Promise<{ data: TrackData; customer: Customer }> {
  const items = await db.select().from(schema.orderItems).where(eq(schema.orderItems.orderId, o.id)).orderBy(asc(schema.orderItems.id));
  return {
    data: {
      valueCents: o.totalCents, currency: 'BRL', orderNumber: o.number, paymentType: o.paymentMethod,
      items: items.map(i => ({ id: String(i.productId ?? i.variantId ?? i.id), name: i.title, priceCents: i.priceCents, quantity: i.quantity })),
    },
    customer: {
      email: o.email, phone: o.phone ?? o.shippingAddress?.phone, name: o.name,
      city: o.shippingAddress?.city, state: o.shippingAddress?.state, zip: o.shippingAddress?.cep, country: 'br',
      street: o.shippingAddress ? `${o.shippingAddress.street} ${o.shippingAddress.number}` : undefined,
      externalId: o.customerId,
    },
  };
}

/** Platforms that already received this order's Purchase (order_events), so a replayed webhook never double counts. */
export async function alreadySent(o: Order, onlyFirst = false): Promise<Set<Platform>> {
  // 1-click purchase: choosing another size creates a new order for the same offer, which must not count again
  const ids = o.parentOrderId == null ? [o.id] : (await db.execute<{ id: number }>(sql`
    select distinct s.id from orders s join order_items i on i.order_id = s.id
    where s.parent_order_id = ${o.parentOrderId} and i.offer in (select offer from order_items where order_id = ${o.id})`)).map(r => Number(r.id));
  // same purchase, made again with the coupon for who did not pay: the first Pix already counted
  if (isRecoveryCode(o.couponCode)) ids.push(...(await db.execute<{ id: number }>(sql`select order_id as id from coupons where code = ${o.couponCode} and order_id is not null`)).map(r => Number(r.id)));
  if (onlyFirst) ids.splice(0, ids.length, ...ids.filter(i => i !== o.id));
  const rows = await db.select({ data: schema.orderEvents.data }).from(schema.orderEvents)
    .where(and(inArray(schema.orderEvents.orderId, ids.length || onlyFirst ? ids : [o.id]), eq(schema.orderEvents.type, 'tracking'),
      sql`${schema.orderEvents.data}->>'kind' = 'conversion'`, sql`${schema.orderEvents.data}->>'event' = 'Purchase'`, sql`(${schema.orderEvents.data}->>'ok')::boolean`));
  return new Set(rows.map(r => (r.data as { platform: Platform }).platform));
}

/** Server-side Purchase: Pix just created or order paid (every gateway, including Pix/boleto confirmed hours later by webhook). */
export async function trackOrderPurchase(orderId: number): Promise<TrackOutcome | null> {
  const [o] = await db.select().from(schema.orders).where(eq(schema.orders.id, orderId)).limit(1);
  if (!o) return null;
  const due = purchasePlatforms({ paid: !!o.paidAt, paymentMethod: o.paymentMethod, hasPix: !!o.paymentData.pixQrCode }, (await loadTrackingConfig()).options.purchaseWhen);
  if (!due.length) return null;
  const sent = await alreadySent(o);
  const only = due.filter(p => !sent.has(p));
  if (!only.length) return {};
  const { data, customer } = await orderTrackData(o);
  const browser = fromOrderTracking(o.tracking);
  // same address as the browser copy (PurchaseBeacon.tsx): the page where the purchase happened, not the button before it
  const at = PURCHASE_PATHS[o.paidAt ? 'paid' : 'pix'], from = browser.eventSourceUrl || process.env.NEXT_PUBLIC_SITE_URL;
  if (from) browser.eventSourceUrl = new URL(at, from).toString();
  const r = await trackConversion('Purchase', { eventId: purchaseEventId(o.number), data, customer, browser, orderId, only });
  if (r.blocked === 'consent' && o.paidAt) {
    await db.insert(schema.orderEvents).values({
      orderId, type: 'tracking', actor: 'system', message: 'Compra não enviada aos anúncios: a cliente recusou os cookies (opção desligada em Marketing).',
      data: { kind: 'conversion', event: 'Purchase', ok: false, blocked: 'consent' },
    }).catch(() => {});
  }
  return r;
}

export function queueOrderPurchase(orderId: number): void {
  const run = () => trackOrderPurchase(orderId).then(() => undefined).catch(e => console.error('[tracking] purchase', orderId, e));
  try { after(run); } catch { void run(); }
}
