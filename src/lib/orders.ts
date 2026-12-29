import 'server-only';
// Order lifecycle. OWNER: checkout agent. The admin and the webhooks call ONLY these
// functions to change an order, so stock, emails and the timeline (order_events) stay consistent.
// Signatures are a contract: do not change them without updating every caller.
import { after } from 'next/server';
import { and, eq, gt, sql } from 'drizzle-orm';
import { db, schema } from '@/lib/db';
import { InsufficientStockError, releaseStock, reserveStock, type Executor, type Tx } from '@/lib/checkout/stock';
import { canRevive, MAX_REVIVALS } from '@/lib/checkout/revive';
import { dropRecoveryCoupons } from '@/lib/checkout/recovery-coupon';
import { queueBackInStock } from '@/lib/stock-alerts';
import { sendOrderEmail } from '@/lib/email/order-emails';
import { hasExpiredEmail, stopRecovery } from '@/lib/email/recovery';
import { getGateway, isGatewayId, GATEWAYS } from '@/lib/payments';
import { queueUtmify } from '@/lib/integrations/utmify';
import { queueOrderPurchase } from '@/lib/tracking';
import { meTrackingUrl } from '@/lib/shipping/melhorenvio';

export type OrderStatus = 'pending' | 'paid' | 'processing' | 'shipped' | 'delivered' | 'cancelled' | 'refunded';
type Order = typeof schema.orders.$inferSelect;
type PaymentStatus = Order['paymentStatus'];

const PAID_STATES: OrderStatus[] = ['paid', 'processing', 'shipped', 'delivered'];
const gatewayName = (id: string) => (isGatewayId(id) ? GATEWAYS[id].name : id);

/** Runs side effects (emails, analytics) after the response when inside a request; inline otherwise (scripts/cron). */
async function defer(fn: () => Promise<unknown>): Promise<void> {
  const run = () => fn().catch(e => console.error('[orders] tarefa em segundo plano falhou:', e));
  try { after(run); } catch { await run(); }
}

async function insertEvent(ex: Executor, orderId: number, type: string, message: string, actor = 'system', data?: unknown) {
  await ex.insert(schema.orderEvents).values({ orderId, type, message, actor, data: data === undefined ? null : (data as object) });
}

async function lockOrder(tx: Tx, orderId: number): Promise<Order> {
  const [o] = await tx.select().from(schema.orders).where(eq(schema.orders.id, orderId)).for('update');
  if (!o) throw new Error('Pedido não encontrado');
  return o;
}

/** Coupon usage counter (max_uses): +1 when an order uses it, -1 when an UNPAID order is cancelled/expires. */
async function couponUse(ex: Executor, code: string, delta: 1 | -1) {
  const where = delta < 0 ? and(eq(schema.coupons.code, code), gt(schema.coupons.usedCount, 0)) : eq(schema.coupons.code, code);
  await ex.update(schema.coupons).set({ usedCount: sql`${schema.coupons.usedCount} + ${delta}` }).where(where);
}

const orderItems = (ex: Executor, orderId: number) =>
  ex.select({ variantId: schema.orderItems.variantId, quantity: schema.orderItems.quantity, title: schema.orderItems.title })
    .from(schema.orderItems).where(eq(schema.orderItems.orderId, orderId));

/** Appends an event to the order timeline. */
export async function addOrderEvent(orderId: number, type: string, message: string, actor = 'system', data?: unknown): Promise<void> {
  await insertEvent(db, orderId, type, message, actor, data);
}

/** First-party analytics 'purchase', attributed to the session/UTM captured when the order was created. */
async function trackPurchase(o: Order) {
  try {
    await db.insert(schema.analyticsEvents).values({
      type: 'purchase', sessionId: o.sessionId ?? `order-${o.id}`, path: `/pedido/`, orderId: o.id, valueCents: o.totalCents,
      utmSource: o.utm?.source, utmMedium: o.utm?.medium, utmCampaign: o.utm?.campaign, referrer: o.utm?.referrer?.slice(0, 500),
    });
  } catch (e) { console.error('[orders] analytics purchase', e); }
}

/** Payment approved (webhook or simulated): status=paid, paidAt, emails "pagamento aprovado" to customer + new-order to admin. Idempotent. */
export async function markOrderPaid(orderId: number, actor = 'webhook'): Promise<void> {
  const changed = await db.transaction(async tx => {
    const o = await lockOrder(tx, orderId);
    if (o.paidAt || PAID_STATES.includes(o.status)) return null; // already paid: no-op
    if (o.status === 'refunded') {
      await insertEvent(tx, orderId, 'payment', `Pagamento aprovado recebido para pedido estornado: verifique no ${gatewayName(o.paymentProvider)}`, actor);
      return null;
    }
    let stockReserved = o.stockReserved;
    if (o.status === 'cancelled' && !o.stockReserved) {
      // paid after it expired: try to take the stock again (savepoint so a failure does not abort the payment)
      try {
        await tx.transaction(async sp => { await reserveStock(sp, await orderItems(sp, orderId)); });
        stockReserved = true;
        await insertEvent(tx, orderId, 'stock', 'Estoque reservado novamente (pagamento chegou depois do cancelamento)', actor);
      } catch (e) {
        await insertEvent(tx, orderId, 'stock', `ATENÇÃO: pagamento chegou depois do cancelamento e não há estoque (${e instanceof Error ? e.message : e}). Fale com a cliente.`, actor);
      }
    }
    // the coupon use was given back when the unpaid order was cancelled: count it again
    if (o.status === 'cancelled' && o.couponCode) await couponUse(tx, o.couponCode, +1);
    const now = new Date();
    await tx.update(schema.orders).set({ status: 'paid', paymentStatus: 'approved', paidAt: now, cancelledAt: null, stockReserved, updatedAt: now })
      .where(eq(schema.orders.id, orderId));
    await insertEvent(tx, orderId, 'payment', 'Pagamento aprovado', actor, { paymentId: o.paymentId, provider: o.paymentProvider });
    return { ...o, status: 'paid' as const };
  });
  if (!changed) return;
  queueUtmify(orderId, 'paid');
  queueOrderPurchase(orderId); // Meta CAPI / TikTok Events API / GA4 MP, event_id order_<number>_purchase (src/lib/tracking)
  await defer(async () => {
    await Promise.all([
      stopRecovery(orderId, { sameCustomer: true }).catch(e => console.error('[orders] parar lembretes', orderId, e)),
      sendOrderEmail('approved', orderId),
      dropRecoveryCoupons(orderId).catch(e => console.error('[orders] cupom de recuperação', orderId, e)),
    ]);
    await sendOrderEmail('admin_new_order', orderId);
    await trackPurchase(changed);
  });
}

/** Sets tracking code/url, status=shipped, shippedAt, emails the customer with the tracking link. */
export async function markOrderShipped(orderId: number, trackingCode: string, trackingUrl: string | null, actor: string): Promise<void> {
  const code = trackingCode.trim().toUpperCase();
  const url = trackingUrl?.trim() || (code ? meTrackingUrl(code) : null);
  const notify = await db.transaction(async tx => {
    const o = await lockOrder(tx, orderId);
    if (o.status === 'cancelled' || o.status === 'refunded') throw new Error('Pedido cancelado não pode ser enviado');
    if (!o.paidAt && o.status === 'pending') throw new Error('O pedido ainda não foi pago');
    if (o.status === 'delivered') throw new Error('O pedido já foi entregue');
    const sameCode = (o.trackingCode ?? '') === code;
    if (o.status === 'shipped' && sameCode && (o.trackingUrl ?? null) === url) return false;
    const now = new Date();
    await tx.update(schema.orders).set({
      status: 'shipped', shippedAt: o.shippedAt ?? now, updatedAt: now,
      ...(code ? { trackingCode: code, trackingUrl: url } : {}),
    }).where(eq(schema.orders.id, orderId));
    if (o.status !== 'shipped') await insertEvent(tx, orderId, 'status', 'Pedido enviado', actor);
    if (code && !sameCode) await insertEvent(tx, orderId, 'tracking', `Código de rastreio: ${code}`, actor, { trackingCode: code, trackingUrl: url });
    return o.status !== 'shipped' || (!!code && !sameCode);
  });
  if (notify) {
    await defer(() => sendOrderEmail('shipped', orderId));
    await defer(() => tellGatewayDelivery(orderId, 'in_transit'));
  }
}

/** Repeats the tracking code at the payment company that asks for it (Beehive). A failure only goes to the order history. */
async function tellGatewayDelivery(orderId: number, status: 'in_transit' | 'delivered'): Promise<void> {
  const [o] = await db.select({ provider: schema.orders.paymentProvider, paymentId: schema.orders.paymentId, code: schema.orders.trackingCode })
    .from(schema.orders).where(eq(schema.orders.id, orderId)).limit(1);
  if (!o?.paymentId || !isGatewayId(o.provider) || !GATEWAYS[o.provider].delivery) return;
  const name = gatewayName(o.provider);
  try {
    await GATEWAYS[o.provider].delivery!(o.paymentId, status, o.code ?? '');
    await addOrderEvent(orderId, 'tracking', status === 'delivered' ? `${name}: avisada da entrega` : `${name}: código de rastreio enviado`, 'system');
  } catch (e) {
    console.error('[orders] rastreio no gateway', orderId, e);
    await addOrderEvent(orderId, 'tracking', `ATENÇÃO: a ${name} não recebeu o rastreio (${(e instanceof Error ? e.message : String(e)).slice(0, 160)}). Coloque o código no painel dela.`, 'system');
  }
}

/** status=delivered, deliveredAt; sends the "entregue + avalie" email (the cron sends a reminder days later). */
export async function markOrderDelivered(orderId: number, actor: string): Promise<void> {
  const changed = await db.transaction(async tx => {
    const o = await lockOrder(tx, orderId);
    if (o.status === 'delivered') return false;
    if (!PAID_STATES.includes(o.status)) throw new Error('Só pedidos pagos/enviados podem ser marcados como entregues');
    const now = new Date();
    await tx.update(schema.orders).set({ status: 'delivered', deliveredAt: now, shippedAt: o.shippedAt ?? now, updatedAt: now }).where(eq(schema.orders.id, orderId));
    await insertEvent(tx, orderId, 'status', 'Pedido entregue', actor);
    return true;
  });
  if (changed) {
    await defer(() => sendOrderEmail('delivered', orderId));
    await defer(() => tellGatewayDelivery(orderId, 'delivered'));
  }
}

type CancelOpts = { refund?: boolean; reason?: string; expired?: boolean; providerRefunded?: 'refunded' | 'charged_back'; silent?: boolean;
  /** the customer changed the size of a 1-click purchase before paying */
  replaced?: boolean;
  /** filled with what this call actually did (for the admin message) */
  outcome?: CancelOutcome };
export type CancelOutcome = { releasedStock: boolean; refunded: boolean };

/**
 * The customer wants to pay a Pix order that expired: takes the stock again and puts it back to "aguardando pagamento".
 * The caller makes the new Pix. Throws InsufficientStockError when a piece is gone.
 */
export async function reviveOrder(orderId: number): Promise<boolean> {
  return db.transaction(async tx => {
    const o = await lockOrder(tx, orderId);
    if (!canRevive(o)) return false;
    const [{ n }] = await tx.execute<{ n: number }>(sql`select count(*)::int as n from order_events where order_id = ${orderId} and type = 'recovery' and data->>'kind' = 'revived'`);
    if (Number(n) >= MAX_REVIVALS) return false;
    const items = await orderItems(tx, orderId);
    // a product taken off the store must not come back through an old link
    const gone = await tx.execute<{ title: string }>(sql`select i.title from order_items i left join products p on p.id = i.product_id left join product_variants v on v.id = i.variant_id
      where i.order_id = ${orderId} and (p.id is null or v.id is null or p.status <> 'active')`);
    if (gone.length) throw new InsufficientStockError(gone[0].title);
    await reserveStock(tx, items);
    if (o.couponCode) await couponUse(tx, o.couponCode, +1);
    // the old code goes away with the old payment: only the new one is shown
    const { pixQrCode: _a, pixQrCodeBase64: _b, pixExpiresAt: _c, ...paymentData } = o.paymentData;
    await tx.update(schema.orders).set({ status: 'pending', paymentStatus: 'pending', cancelledAt: null, stockReserved: true, paymentData: { ...paymentData, pixExpiresAt: new Date(Date.now() + 30 * 60_000).toISOString() }, updatedAt: new Date() })
      .where(eq(schema.orders.id, orderId));
    await insertEvent(tx, orderId, 'recovery', 'A cliente voltou para pagar: pedido reaberto e estoque reservado de novo', 'cliente', { kind: 'revived' });
    return true;
  });
}

/** Shared cancel/expire/refund path. Releases reserved stock exactly once (orders.stock_reserved). */
async function cancelInternal(orderId: number, actor: string, opts: CancelOpts): Promise<boolean> {
  const [o] = await db.select().from(schema.orders).where(eq(schema.orders.id, orderId)).limit(1);
  if (!o) throw new Error('Pedido não encontrado');
  if (opts.expired && (o.status !== 'pending' || o.paidAt)) return false;
  const alreadyClosed = o.status === 'cancelled' || o.status === 'refunded';
  const wantsRefund = !!opts.refund && !!o.paidAt && o.paymentStatus === 'approved';
  if (alreadyClosed && !wantsRefund && !opts.providerRefunded) return false;
  if (opts.providerRefunded && o.status === 'refunded') return false;

  // External calls first: if the refund fails nothing changes and the admin sees the error.
  let refunded = !!opts.providerRefunded;
  if (wantsRefund && !refunded) {
    const gw = gatewayName(o.paymentProvider);
    if (!o.paymentId) throw new Error(`Pedido sem ID de pagamento: estorne direto no ${gw}`);
    try {
      await getGateway(o.paymentProvider).refund(o.paymentId, `refund-order-${o.id}`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      await addOrderEvent(orderId, 'payment', `Falha no estorno: ${msg}`, actor);
      throw new Error(`Não foi possível estornar no ${gw}: ${msg}`);
    }
    refunded = true;
  } else if (!o.paidAt && o.paymentId && o.paymentProvider !== 'simulated' && (o.paymentStatus === 'pending' || o.paymentStatus === 'in_process')) {
    // so the Pix/boleto can no longer be paid (best effort; not every gateway has a cancel endpoint)
    try { await getGateway(o.paymentProvider).cancel(o.paymentId); } catch (e) { console.warn('[orders] cancelar pagamento no gateway', e instanceof Error ? e.message : e); }
  }

  const done = await db.transaction(async tx => {
    const cur = await lockOrder(tx, orderId);
    if (opts.expired && (cur.status !== 'pending' || cur.paidAt)) return false; // paid meanwhile
    if (cur.status === 'refunded' || (cur.status === 'cancelled' && !refunded)) return false;
    const now = new Date();
    const paymentStatus: PaymentStatus = refunded ? 'refunded' : cur.paidAt ? cur.paymentStatus : opts.expired ? 'expired' : 'cancelled';
    const releasable = ['pending', 'paid', 'processing', 'cancelled'].includes(cur.status);
    let released = false;
    if (releasable) {
      const r = await tx.update(schema.orders).set({ stockReserved: false }).where(and(eq(schema.orders.id, orderId), eq(schema.orders.stockReserved, true)))
        .returning({ id: schema.orders.id });
      if (r.length && cur.stockReserved) {
        await releaseStock(tx, await orderItems(tx, orderId));
        released = true;
      }
    }
    await tx.update(schema.orders).set({
      status: refunded ? 'refunded' : 'cancelled', paymentStatus, cancelledAt: cur.cancelledAt ?? now, updatedAt: now,
    }).where(eq(schema.orders.id, orderId));
    // an unpaid order that never happened must not use up a limited coupon
    if (cur.status === 'pending' && !cur.paidAt && cur.couponCode) await couponUse(tx, cur.couponCode, -1);
    const what = opts.providerRefunded === 'charged_back' ? 'Chargeback (contestação) no cartão: pedido marcado como estornado'
      : refunded ? (opts.providerRefunded ? `Pagamento estornado no ${gatewayName(cur.paymentProvider)}` : 'Pedido cancelado e pagamento estornado')
        : opts.replaced ? 'Pedido cancelado antes de pagar: a cliente trocou a opção ou o Pix não foi gerado'
        : opts.expired ? 'Pedido cancelado automaticamente: pagamento não identificado no prazo' : 'Pedido cancelado';
    await insertEvent(tx, orderId, 'status', opts.reason && !opts.expired ? `${what}. Motivo: ${opts.reason}` : what, actor);
    if (released) await insertEvent(tx, orderId, 'stock', 'Estoque reservado devolvido', actor);
    return { refunded, released };
  });
  if (opts.outcome && done) { opts.outcome.releasedStock = done.released; opts.outcome.refunded = done.refunded; }
  if (done && done.released) queueBackInStock();
  if (done && done.refunded) queueUtmify(orderId, opts.providerRefunded === 'charged_back' ? 'chargedback' : 'refunded');
  // a Pix that ran out keeps its reminders (she can pay it again with one click); any other end stops them
  const pixRanOut = !!opts.expired && !opts.replaced && o.paymentMethod === 'pix' && !o.parentOrderId;
  if (done && !pixRanOut) await defer(() => stopRecovery(orderId));
  if (done && !opts.silent && opts.providerRefunded !== 'charged_back') {
    await defer(async () => {
      if (!pixRanOut) return sendOrderEmail('cancelled', orderId, { reason: opts.reason, refunded, expired: opts.expired });
      if (!(await hasExpiredEmail(orderId))) await sendOrderEmail('pix_expired', orderId);
    });
  }
  return !!done;
}

/** Cancels (and releases reserved stock once). Refunds through the order's gateway when `refund` and the order was paid. */
/** Cancels (and optionally refunds) an order. Returns what actually happened: reserved stock given back, payment refunded. */
export async function cancelOrder(orderId: number, actor: string, opts?: { refund?: boolean; reason?: string }): Promise<CancelOutcome> {
  const outcome: CancelOutcome = { releasedStock: false, refunded: false };
  await cancelInternal(orderId, actor, { refund: opts?.refund, reason: opts?.reason, outcome });
  return outcome;
}

/** Payment window ended without payment (cron / opportunistic): cancel + release stock. Returns false if it was paid meanwhile. */
export async function expireOrder(orderId: number): Promise<boolean> {
  return cancelInternal(orderId, 'system', { expired: true });
}

/** 1-click purchase given up before paying (other size, Pix not created): no e-mail. Returns false if it was paid meanwhile. */
export async function dropUnpaidOrder(orderId: number): Promise<boolean> {
  return cancelInternal(orderId, 'cliente', { expired: true, replaced: true, silent: true });
}

/** Refund/chargeback reported by the gateway (webhook): status=refunded, stock released when not shipped. */
export async function markOrderRefundedByProvider(orderId: number, kind: 'refunded' | 'charged_back', actor = 'webhook'): Promise<void> {
  await cancelInternal(orderId, actor, { providerRefunded: kind });
}

/** Payment attempt status that does not change the order status (rejected, in_process, cancelled at MP…). */
export async function setPaymentStatus(orderId: number, paymentStatus: PaymentStatus, message: string, actor = 'webhook', data?: unknown): Promise<void> {
  await db.transaction(async tx => {
    const o = await lockOrder(tx, orderId);
    if (o.paidAt || o.status !== 'pending') { await insertEvent(tx, orderId, 'payment', message, actor, data); return; }
    await tx.update(schema.orders).set({ paymentStatus, updatedAt: new Date() }).where(eq(schema.orders.id, orderId));
    await insertEvent(tx, orderId, 'payment', message, actor, data);
  });
}

/** Generic status change from the admin (processing, etc.). Uses the specific functions above when they apply. */
export async function setOrderStatus(orderId: number, status: OrderStatus, actor: string): Promise<void> {
  const [o] = await db.select().from(schema.orders).where(eq(schema.orders.id, orderId)).limit(1);
  if (!o) throw new Error('Pedido não encontrado');
  if (o.status === status) return;
  switch (status) {
    case 'paid':
      if (o.paidAt) {
        await db.transaction(async tx => {
          await lockOrder(tx, orderId);
          await tx.update(schema.orders).set({ status: 'paid', updatedAt: new Date() }).where(eq(schema.orders.id, orderId));
          await insertEvent(tx, orderId, 'status', 'Status alterado para Pago', actor);
        });
        return;
      }
      return markOrderPaid(orderId, actor);
    case 'shipped': return markOrderShipped(orderId, o.trackingCode ?? '', o.trackingUrl, actor);
    case 'delivered': return markOrderDelivered(orderId, actor);
    case 'cancelled': await cancelOrder(orderId, actor); return;
    case 'refunded': await cancelOrder(orderId, actor, { refund: true }); return;
    case 'processing':
      if (!o.paidAt || o.status === 'cancelled' || o.status === 'refunded') throw new Error('Só pedidos pagos podem ir para "Em separação"');
      break;
    case 'pending':
      throw new Error('Não é possível voltar um pedido para "Aguardando pagamento"');
  }
  await db.transaction(async tx => {
    await lockOrder(tx, orderId);
    await tx.update(schema.orders).set({ status, updatedAt: new Date() }).where(eq(schema.orders.id, orderId));
    await insertEvent(tx, orderId, 'status', `Status alterado para ${status === 'processing' ? 'Em separação' : status}`, actor);
  });
  // only when it moves forward (going back from "enviado" is a correction, not news)
  if (status === 'processing' && o.status === 'paid') await defer(() => sendOrderEmail('processing', orderId));
}
