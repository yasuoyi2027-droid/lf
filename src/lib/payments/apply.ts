import 'server-only';
import { and, desc, eq, sql } from 'drizzle-orm';
import { db, schema } from '@/lib/db';
import { addOrderEvent, markOrderPaid, markOrderRefundedByProvider, setPaymentStatus } from '@/lib/orders';
import { queueUtmify } from '@/lib/integrations/utmify';
import type { PaymentData } from '@/lib/db/schema';
import { paymentMessage, paymentStatusLabel } from './messages';
import { GATEWAYS, getGateway } from './index';
import type { GatewayId, RemotePayment } from './types';

type Order = typeof schema.orders.$inferSelect;

/** The order a remote payment belongs to: by our reference when the gateway keeps one, else by payment id (current or any past attempt). */
async function findOrder(gateway: GatewayId, p: RemotePayment): Promise<Order | null> {
  const ref = Number(p.orderRef);
  if (Number.isInteger(ref) && ref > 0) {
    const [o] = await db.select().from(schema.orders).where(eq(schema.orders.id, ref)).limit(1);
    if (o) return o;
  }
  const [cur] = await db.select().from(schema.orders)
    .where(and(eq(schema.orders.paymentProvider, gateway), eq(schema.orders.paymentId, p.id))).limit(1);
  if (cur) return cur;
  // an older attempt of a retried order (every attempt is logged with its paymentId + provider)
  const [ev] = await db.select({ orderId: schema.orderEvents.orderId }).from(schema.orderEvents)
    .where(and(eq(schema.orderEvents.type, 'payment'), sql`${schema.orderEvents.data}->>'paymentId' = ${p.id}`, sql`${schema.orderEvents.data}->>'provider' = ${gateway}`))
    .orderBy(desc(schema.orderEvents.id)).limit(1);
  if (!ev) return null;
  const [o] = await db.select().from(schema.orders).where(eq(schema.orders.id, ev.orderId)).limit(1);
  return o ?? null;
}

/**
 * Applies a payment re-fetched from the gateway API to its order (webhooks never trust the notification body).
 * Checks the amount before marking paid; an approved older attempt becomes the order's payment.
 */
export async function applyRemotePayment(gateway: GatewayId, p: RemotePayment): Promise<{ orderId: number | null; result: string }> {
  const o = await findOrder(gateway, p);
  if (!o) return { orderId: null, result: 'pedido não encontrado' };
  const orderId = o.id;
  const name = GATEWAYS[gateway].name;
  const isCurrent = o.paymentId === p.id && o.paymentProvider === gateway;
  if (!isCurrent && o.paymentProvider !== gateway) {
    // only accept when this payment id was really created for this order
    const [ev] = await db.select({ id: schema.orderEvents.id }).from(schema.orderEvents)
      .where(and(eq(schema.orderEvents.orderId, orderId), eq(schema.orderEvents.type, 'payment'), sql`${schema.orderEvents.data}->>'paymentId' = ${p.id}`, sql`${schema.orderEvents.data}->>'provider' = ${gateway}`))
      .limit(1);
    if (!ev) return { orderId, result: `pedido não é do gateway ${gateway}` };
  }
  const data = { paymentId: p.id, provider: gateway, status: p.status, statusDetail: p.statusDetail, amountCents: p.amountCents };

  if (p.status === 'approved') {
    if (p.amountCents !== o.totalCents || (p.currency && p.currency !== 'BRL')) {
      await addOrderEvent(orderId, 'payment', `ATENÇÃO: pagamento ${p.id} (${name}) aprovado com valor divergente (${(p.amountCents / 100).toFixed(2)} ${p.currency}; pedido ${(o.totalCents / 100).toFixed(2)}). Não marcado como pago.`, 'webhook', data);
      return { orderId, result: 'valor divergente' };
    }
    if (o.paidAt && !isCurrent) {
      await addOrderEvent(orderId, 'payment', `ATENÇÃO: a cliente pagou duas vezes. O pagamento ${p.id} (${name}) também foi aprovado. Devolva um deles no painel da ${name}.`, 'webhook', data);
      return { orderId, result: 'pago duas vezes' };
    }
    if (!isCurrent) {
      // an older attempt (e.g. a Pix generated before a retry, maybe at another gateway) was paid: it is the payment now
      const paymentData: PaymentData = { ...o.paymentData, statusDetail: p.statusDetail ?? undefined };
      if (p.card) Object.assign(paymentData, { installments: p.card.installments, cardBrand: p.card.brand, cardLast4: p.card.last4 });
      await db.update(schema.orders).set({
        paymentId: p.id, paymentProvider: gateway, paymentData, paymentMethod: p.method ?? o.paymentMethod, updatedAt: new Date(),
      }).where(eq(schema.orders.id, orderId));
    }
    if (o.paidAt) {
      // already paid: only log a change of detail (e.g. a chargeback dispute opened at the gateway)
      if (p.statusDetail && p.statusDetail !== (o.paymentData.statusDetail ?? null)) {
        await db.update(schema.orders).set({ paymentData: { ...o.paymentData, statusDetail: p.statusDetail } }).where(eq(schema.orders.id, orderId));
        await addOrderEvent(orderId, 'payment', `${name}: ${p.statusDetail}`, 'webhook', data);
      }
      return { orderId, result: 'já pago' };
    }
    await markOrderPaid(orderId, 'webhook');
    return { orderId, result: 'pago' };
  }

  if (p.status === 'refunded') {
    if (!isCurrent && !o.paidAt) return { orderId, result: 'estorno de tentativa antiga ignorado' };
    await markOrderRefundedByProvider(orderId, p.refundKind === 'charged_back' ? 'charged_back' : 'refunded');
    return { orderId, result: p.refundKind ?? 'refunded' };
  }

  if (!isCurrent) {
    await addOrderEvent(orderId, 'payment', `${name}: tentativa anterior ${p.id} está ${paymentStatusLabel(p.status)}`, 'webhook', data);
    return { orderId, result: 'tentativa antiga' };
  }
  const ps = p.status === 'rejected' ? 'rejected' : p.status === 'cancelled' ? 'cancelled' : p.status === 'in_process' ? 'in_process' : 'pending';
  if (o.paymentStatus === ps && (o.paymentData.statusDetail ?? null) === (p.statusDetail ?? null)) return { orderId, result: 'sem mudança' };
  if (p.statusDetail && !o.paidAt) {
    await db.update(schema.orders).set({ paymentData: { ...o.paymentData, statusDetail: p.statusDetail } }).where(eq(schema.orders.id, orderId));
  }
  await setPaymentStatus(orderId, ps, `${name}: pagamento ${paymentStatusLabel(p.status)} · ${paymentMessage(p.status, p.statusDetail)}`, 'webhook', data);
  if (ps === 'rejected' && !o.paidAt && o.paymentStatus !== 'rejected') queueUtmify(orderId, 'refused');
  return { orderId, result: ps };
}

/**
 * Asks the gateway about an order that is still waiting (a webhook can be late or lost). True when the order got paid.
 * Called while the customer looks at the Pix (at most every 12 s per order) and before an unpaid order expires.
 */
export async function reconcilePayment(orderId: number): Promise<boolean> {
  const [o] = await db.select({ provider: schema.orders.paymentProvider, paymentId: schema.orders.paymentId, status: schema.orders.status, paidAt: schema.orders.paidAt })
    .from(schema.orders).where(eq(schema.orders.id, orderId)).limit(1);
  if (!o?.paymentId || o.paidAt || o.status !== 'pending' || o.provider === 'simulated') return false;
  const p = await getGateway(o.provider).getPayment(o.paymentId);
  return p.status === 'pending' ? false : (await applyRemotePayment(o.provider as GatewayId, p)).result === 'pago';
}
