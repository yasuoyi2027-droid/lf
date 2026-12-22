import 'server-only';
// 1-click offer of the thank-you page. The customer already gave name, CPF and address in the order she just paid, so
// "EU QUERO" creates a second order linked to it (parentOrderId, same box, no shipping) and its Pix, with nothing to type.
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { db, schema } from '@/lib/db';
import { variantLabel } from '@/lib/colors';
import { randomToken } from '@/lib/crypto';
import { brl } from '@/lib/money';
import { sendOrderEmail } from '@/lib/email/order-emails';
import { queueUtmify } from '@/lib/integrations/utmify';
import { refreshStockFor } from '@/lib/integrations/nuvemshop';
import { offerProducts } from '@/lib/offers';
import type { UpsellOrder, UpsellView } from '@/lib/offers/types';
import { dropUnpaidOrder } from '@/lib/orders';
import { resolveGateway, simulatedAllowed } from '@/lib/payments';
import { getSettings } from '@/lib/settings';
import { attemptPayment, expireStaleOrders, runAfter } from './create-order';
import { InsufficientStockError, reserveStock } from './stock';

type Order = typeof schema.orders.$inferSelect;
const o = schema.orders, ev = schema.orderEvents, it = schema.orderItems;
const DAY = 86_400_000;
const GRACE = 30_000; // she tapped in the last second

/** The offer only makes sense while the box is still in the store. */
const canOffer = (p: Order) => !p.parentOrderId && !!p.paidAt && (p.status === 'paid' || p.status === 'processing');

async function pixAvailable() {
  return (await getSettings()).payments.methods.includes('pix') ? resolveGateway('pix') : null;
}

type Child = UpsellOrder & { id: number; createdAt: Date };
/** 1-click orders of this order that are waiting for the Pix or paid. */
async function childOrders(parentId: number): Promise<Child[]> {
  const rows = await db.select({ order: o, item: it }).from(o).innerJoin(it, eq(it.orderId, o.id))
    .where(and(eq(o.parentOrderId, parentId), inArray(o.status, ['pending', 'paid', 'processing', 'shipped', 'delivered']))).orderBy(asc(o.id));
  return rows.map(({ order: c, item }) => ({
    id: c.id, createdAt: c.createdAt, itemId: item.offer?.replace(/^upsell:/, '') ?? '', token: c.publicToken, number: c.number, title: item.title, variantId: item.variantId, variantTitle: item.variantTitle,
    imageUrl: item.imageUrl, totalCents: c.totalCents, paid: !!c.paidAt, pixQrCode: c.paymentData.pixQrCode ?? null, pixQrCodeBase64: c.paymentData.pixQrCodeBase64 ?? null,
    pixExpiresAt: c.paymentData.pixExpiresAt ?? null, simulated: c.paymentProvider === 'simulated' && simulatedAllowed(),
  }));
}
const forBrowser = ({ id: _id, createdAt: _at, ...c }: Child): UpsellOrder => c;

/** Deadline of this customer. It starts the first time she sees the offer and never starts again (reloading does not help). */
async function deadline(p: Order, minutes: number, start: boolean): Promise<{ until: Date; closed: boolean } | null> {
  const find = async () => (await db.select({ data: ev.data }).from(ev).where(and(eq(ev.orderId, p.id), eq(ev.type, 'upsell'))).orderBy(asc(ev.id)).limit(1))[0]?.data as { until?: string; closed?: boolean } | undefined;
  const seen = await find();
  if (seen?.until) return { until: new Date(seen.until), closed: !!seen.closed };
  // old orders opened again from an e-mail do not start an offer
  if (!start || !p.paidAt || Date.now() - p.paidAt.getTime() > 2 * DAY) return null;
  await db.insert(ev).values({ orderId: p.id, type: 'upsell', actor: 'cliente', message: `Viu a oferta de 1 clique (vale por ${minutes} min)`, data: { until: new Date(Date.now() + minutes * 60_000).toISOString() } });
  const saved = await find();
  return saved?.until ? { until: new Date(saved.until), closed: !!saved.closed } : null;
}

/** "NÃO QUERO": the offer page does not come back when she reloads. */
export async function declineUpsell(token: string): Promise<void> {
  const [p] = await db.select({ id: o.id }).from(o).where(eq(o.publicToken, token)).limit(1);
  if (!p) return;
  const [seen] = await db.select({ id: ev.id, data: ev.data }).from(ev).where(and(eq(ev.orderId, p.id), eq(ev.type, 'upsell'))).orderBy(asc(ev.id)).limit(1);
  const data = seen?.data as { closed?: boolean } | null | undefined;
  if (!seen || data?.closed) return;
  await db.update(ev).set({ data: { ...data, closed: true } }).where(eq(ev.id, seen.id));
}

const parts = (label: string | null) => (label ?? '').toLowerCase().split('/').map(x => x.trim()).filter(Boolean);

export async function upsellFor(p: Order, items: { productId: number | null; variantTitle: string | null }[]): Promise<UpsellView | null> {
  if (p.parentOrderId || !p.paidAt || p.status === 'cancelled' || p.status === 'refunded') return null;
  const { upsell } = (await getSettings()).offers;
  const children = await childOrders(p.id);
  const paid = new Set(children.filter(c => c.paid).map(c => c.itemId));
  const view: UpsellView = { title: upsell.title, text: upsell.text, buttonLabel: upsell.buttonLabel, declineLabel: upsell.declineLabel || 'NÃO QUERO', endsAt: null, closed: false, items: [], orders: children.map(forBrowser) };
  if (upsell.enabled && canOffer(p) && await pixAvailable()) {
    const bought = new Set(items.map(i => i.productId));
    const list = upsell.items.filter(u => u.enabled && !paid.has(u.id) && !bought.has(u.productId));
    const products = await offerProducts(list.map(u => u.productId));
    const prefer = [...new Set(items.flatMap(i => parts(i.variantTitle)))];
    const offers = list.flatMap(u => {
      const product = products.find(x => x.id === u.productId);
      return product ? [{ id: u.id, priceCents: u.priceCents, product, prefer }] : [];
    });
    if (offers.length) {
      const d = await deadline(p, upsell.minutes, true);
      if (d && d.until.getTime() > Date.now()) { view.items = offers; view.endsAt = d.until.toISOString(); }
      view.closed = !!d?.closed;
    }
  }
  return view.items.length || view.orders.length ? view : null;
}

export type BuyUpsellResult = { ok: true; order: UpsellOrder } | { ok: false; error: string; gone?: boolean };

export async function buyUpsell(input: { token: string; itemId: string; variantId: number }, ctx: { ip?: string | null } = {}): Promise<BuyUpsellResult> {
  const [p] = await db.select().from(o).where(eq(o.publicToken, input.token)).limit(1);
  if (!p) return { ok: false, error: 'Pedido não encontrado' };
  const ofItem = async () => (await childOrders(p.id)).find(c => c.itemId === input.itemId);
  const before = await ofItem();
  if (before && (before.paid || (before.variantId === input.variantId && before.pixQrCode))) return { ok: true, order: forBrowser(before) };

  // tapped twice: the first tap is still talking to the bank, so wait a little for its Pix
  const waitForPix = async (): Promise<BuyUpsellResult> => {
    for (let i = 0; i < 20; i++) {
      const c = await ofItem();
      if (c?.pixQrCode || c?.paid) return { ok: true, order: forBrowser(c) };
      await new Promise(r => setTimeout(r, 500));
    }
    return { ok: false, error: 'Seu Pix está sendo gerado. Toque de novo em alguns segundos.' };
  };
  if (before && !before.pixQrCode && Date.now() - before.createdAt.getTime() < 30_000) return waitForPix();

  const { upsell } = (await getSettings()).offers;
  const cfg = upsell.items.find(u => u.id === input.itemId && u.enabled);
  if (!upsell.enabled || !cfg || !canOffer(p)) return { ok: false, gone: true, error: 'Esta oferta não está mais disponível.' };
  const d = await deadline(p, upsell.minutes, false);
  if (!d || d.until.getTime() + GRACE < Date.now()) return { ok: false, gone: true, error: 'O tempo desta oferta acabou.' };
  const gateway = await pixAvailable();
  if (!gateway) return { ok: false, error: 'O Pix está indisponível agora. Tente de novo em alguns minutos.' };

  await refreshStockFor([input.variantId]);
  const [v] = await db.select({ v: schema.productVariants, p: schema.products }).from(schema.productVariants).innerJoin(schema.products, eq(schema.products.id, schema.productVariants.productId))
    .where(eq(schema.productVariants.id, input.variantId)).limit(1);
  if (!v || v.p.id !== cfg.productId || v.p.status !== 'active') return { ok: false, gone: true, error: 'Esta oferta não está mais disponível.' };
  if (v.v.trackStock && v.v.stock < 1 && before?.variantId !== input.variantId) return { ok: false, error: 'Esta opção acabou de esgotar. Escolha outra.' };
  // other size, or the Pix could not be created before: the unpaid order leaves and gives its piece back
  if (before && !(await dropUnpaidOrder(before.id))) {
    const now = await ofItem();
    if (now) return { ok: true, order: forBrowser(now) }; // it was paid meanwhile
  }

  const images = await db.select({ url: schema.productImages.url }).from(schema.productImages).where(eq(schema.productImages.productId, v.p.id)).orderBy(asc(schema.productImages.position));
  const priceCents = Math.min(cfg.priceCents, v.v.priceCents);
  const label = variantLabel(v.v.optionValues);
  const line = {
    productId: v.p.id, variantId: v.v.id, title: v.p.title, variantTitle: label || null, sku: v.v.sku, imageUrl: (v.v.imagePosition ? images[v.v.imagePosition - 1]?.url : undefined) ?? images[0]?.url ?? null,
    priceCents, quantity: 1, offer: `upsell:${cfg.id}`,
  };
  let id: number | null = null;
  try {
    id = await db.transaction(async tx => {
      // two taps at the same time: the second waits here and finds the order of the first
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`upsell:${p.id}:${cfg.id}`}))`);
      const [dup] = await tx.select({ id: o.id }).from(o).innerJoin(it, eq(it.orderId, o.id))
        .where(and(eq(o.parentOrderId, p.id), eq(it.offer, line.offer), inArray(o.status, ['pending', 'paid', 'processing', 'shipped', 'delivered']))).limit(1);
      if (dup) return null;
      const [{ n }] = await tx.execute<{ n: string }>(sql`select nextval('order_number_seq') as n`);
      const [order] = await tx.insert(o).values({
        number: Number(n), publicToken: randomToken(), parentOrderId: p.id, customerId: p.customerId, email: p.email, name: p.name, phone: p.phone, cpfEncrypted: p.cpfEncrypted,
        shippingAddress: p.shippingAddress, status: 'pending', paymentStatus: 'pending', paymentMethod: 'pix', paymentProvider: gateway.id,
        subtotalCents: priceCents, discountCents: 0, shippingCents: 0, totalCents: priceCents,
        shipping: { provider: 'manual', serviceId: 'junto', carrier: p.shipping?.carrier ?? '', name: `junto com o pedido #${p.number}`, priceCents: 0, days: p.shipping?.days ?? null },
        stockReserved: true, utm: p.utm, sessionId: p.sessionId, tracking: { ...p.tracking, ...(ctx.ip ? { ip: ctx.ip } : {}) },
      }).returning({ id: o.id });
      await tx.insert(it).values({ orderId: order.id, ...line });
      await reserveStock(tx, [{ variantId: v.v.id, quantity: 1, title: label ? `${v.p.title} (${label})` : v.p.title }]);
      await tx.insert(ev).values([
        { orderId: order.id, type: 'created', actor: 'cliente', message: `Compra em 1 clique na página de obrigado do pedido #${p.number} · ${brl(priceCents)} · Pix`, data: { provider: gateway.id, goodsDiscountCents: 0, pixDiscountPercent: 0 } },
        { orderId: order.id, type: 'stock', actor: 'system', message: 'Estoque reservado' },
      ]);
      return order.id;
    });
  } catch (e) {
    if (e instanceof InsufficientStockError) return { ok: false, error: 'Esta opção acabou de esgotar. Escolha outra.' };
    throw e;
  }
  if (id == null) return waitForPix();
  const pay = await attemptPayment(id, { method: 'pix' }, 'cliente', ctx);
  const made = await ofItem();
  if (!made || (!made.paid && !made.pixQrCode)) {
    await dropUnpaidOrder(id).catch(e => console.error('[upsell] desfazer pedido', id, e));
    return { ok: false, error: pay.status === 'error' ? pay.message : 'Não deu para gerar o Pix agora. Toque de novo.' };
  }
  queueUtmify(id, 'waiting_payment', { ip: ctx.ip });
  runAfter(async () => { await sendOrderEmail('received', id); await expireStaleOrders(20); });
  return { ok: true, order: forBrowser(made) };
}
