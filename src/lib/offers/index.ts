import 'server-only';
// Offers read model: active promotions, product data for the offer widgets and the thank-you coupon.
import { looksOf } from './looks';
import { cache } from 'react';
import { and, asc, eq, gt, inArray, isNull, lte, or, sql } from 'drizzle-orm';
import { db, schema } from '@/lib/db';
import { getCards } from '@/lib/catalog';
import { variantLabel } from '@/lib/colors';
import { randomInt } from 'node:crypto';
import { getSettings } from '@/lib/settings';
import type { CartItem } from '@/lib/cart/store';
import { setDiscount, type EnginePromo } from './engine';
import { KIT_DEFAULTS, kitText, type BumpView, type KitConfig, type KitView, type OfferProduct } from './types';

export type PromotionRow = typeof schema.promotions.$inferSelect;

/** Products of the chosen collections, including their subcollections (hidden ones too: handy for a promo-only group). */
export async function productsInCollections(collectionIds: number[]): Promise<number[]> {
  if (!collectionIds.length) return [];
  const rows = await db.execute<{ product_id: number }>(sql`
    with recursive t as (
      select id from collections where id in (${sql.join(collectionIds.map(i => sql`${i}`), sql`, `)})
      union select c.id from collections c join t on c.parent_id = t.id)
    select distinct pc.product_id from product_collections pc join t on t.id = pc.collection_id`);
  return rows.map(r => Number(r.product_id));
}

export async function promoProductIds(p: Pick<PromotionRow, 'scope' | 'collectionIds' | 'productIds'>): Promise<number[] | null> {
  return p.scope === 'all' ? null : p.scope === 'products' ? p.productIds : productsInCollections(p.collectionIds);
}

export const promoLive = (p: Pick<PromotionRow, 'isActive' | 'startsAt' | 'endsAt'>, now = new Date()) => p.isActive && (!p.startsAt || p.startsAt <= now) && (!p.endsAt || p.endsAt > now);

const RANK = { products: 0, collections: 1, all: 2 } as const;

/** Promotions valid now. Cached per request. */
export const activePromos = cache(async (): Promise<(EnginePromo & { kit: KitConfig; endsAt: Date | null })[]> => {
  const now = new Date();
  const { kits } = (await getSettings()).offers;
  const t = schema.promotions;
  const rows = await db.select().from(t).where(and(eq(t.isActive, true), or(isNull(t.startsAt), lte(t.startsAt, now)), or(isNull(t.endsAt), gt(t.endsAt, now)))).orderBy(asc(t.id));
  return Promise.all(rows.map(async r => {
    const ids = await promoProductIds(r);
    const kit = { ...KIT_DEFAULTS, ...kits[r.id] };
    return { id: r.id, name: r.name, kind: r.kind, qty: r.qty, value: r.value, maxTimes: r.maxTimes, productIds: ids ? new Set(ids) : null, sameProduct: kit.sameProduct, rank: RANK[r.scope], kit, endsAt: r.endsAt };
  }));
});

/** For the labels on product cards (serializable). The offer made for the product comes before the one of the whole store. */
export async function promoTags(): Promise<{ id: number; label: string; productIds: number[] | null }[]> {
  return (await activePromos()).filter(p => p.kit.onCards).sort((a, b) => (a.rank ?? 2) - (b.rank ?? 2)).map(p => ({ id: p.id, label: p.name, productIds: p.productIds ? [...p.productIds] : null }));
}

/** Kit boxes of a product page. A product with an offer of its own does not show the general one: one message at a time. */
export async function kitsFor(productId: number): Promise<KitView[]> {
  const mine = (await activePromos()).filter(p => !p.productIds || p.productIds.has(productId));
  const top = Math.min(...mine.map(p => p.rank ?? 2));
  const boxes = await Promise.all(mine.filter(p => (p.rank ?? 2) === top).sort((a, b) => a.qty - b.qty || a.id - b.id).slice(0, 3).map(async p => {
    const counts = (id: number) => !p.productIds || p.productIds.has(id);
    let products: OfferProduct[] = [];
    const ownOnly = !p.sameProduct && p.kit.ownOnly.includes(productId);
    if (ownOnly) products = await offerProducts([productId]);
    else if (!p.sameProduct && p.kit.productIds.length) products = await offerProducts(p.kit.productIds.filter(counts));
    else if (!p.sameProduct) {
      const [own, others] = await Promise.all([offerProducts([productId]), autoPicks([productId], 11, p.productIds)]);
      products = (own[0]?.variants.length ?? 0) > 1 ? [...own, ...others] : [...others, ...own]; // the same piece in another color comes first
    }
    // a set made only of this piece that costs the same or more than buying one by one is not an offer (the price dropped)
    const dear = ownOnly || p.sameProduct ? (await offerProducts([productId]))[0]?.variants.reduce((n, v) => Math.max(n, v.priceCents), 0) ?? 0 : 0;
    if ((ownOnly || p.sameProduct) && !setDiscount(p, Array.from({ length: p.qty }, () => dear))) return null;
    return {
      id: p.id, name: p.name, title: p.kit.title || p.name, text: p.kit.text || (ownOnly ? kitText({ ...p, sameProduct: false }).replace('Pode misturar.', 'Pode misturar modelos e tamanhos.') : kitText({ ...p, sameProduct: p.kit.sameProduct })), kind: p.kind, qty: p.qty, value: p.value, maxTimes: p.maxTimes,
      sameProduct: p.kit.sameProduct, endsAt: p.endsAt?.toISOString() ?? null, countIds: p.productIds ? [...p.productIds] : null, products,
    };
  }));
  return boxes.filter(b => b !== null);
}

/** Products (in the given order) with their variants in stock; sold-out and inactive ones are dropped. */
export async function offerProducts(ids: number[]): Promise<OfferProduct[]> {
  const cards = (await getCards([...new Set(ids)])).filter(c => c.available);
  if (!cards.length) return [];
  const pid = cards.map(c => c.id);
  const [vars, imgs] = await Promise.all([
    db.select().from(schema.productVariants).where(inArray(schema.productVariants.productId, pid)).orderBy(asc(schema.productVariants.position), asc(schema.productVariants.id)),
    db.select({ productId: schema.productImages.productId, url: schema.productImages.url }).from(schema.productImages).where(inArray(schema.productImages.productId, pid)).orderBy(asc(schema.productImages.position)),
  ]);
  return cards.flatMap(c => {
    const im = imgs.filter(i => i.productId === c.id);
    const variants = vars.filter(v => v.productId === c.id && (!v.trackStock || v.stock > 0)).map(v => ({
      id: v.id, label: variantLabel(v.optionValues), priceCents: v.priceCents,
      compareAtCents: v.compareAtCents && v.compareAtCents > v.priceCents ? v.compareAtCents : null,
      maxStock: v.trackStock ? v.stock : 99, imageUrl: (v.imagePosition ? im[v.imagePosition - 1]?.url : undefined) ?? im[0]?.url ?? null,
    }));
    if (!variants.length) return [];
    const cheap = variants.reduce((a, b) => (b.priceCents < a.priceCents ? b : a));
    return [{ id: c.id, handle: c.handle, title: c.title, imageUrl: im[0]?.url ?? null, priceCents: cheap.priceCents, compareAtCents: cheap.compareAtCents, variants }];
  });
}

/** Automatic picks: first what completes a promotion of the cart, then the same collections, then the best sellers. */
async function autoPicks(inCart: number[], limit: number, only: Set<number> | null = null): Promise<OfferProduct[]> {
  if (only && ![...only].some(i => !inCart.includes(i))) return [];
  const cart = new Set(inCart);
  const promos = (await activePromos()).filter(p => p.productIds && inCart.some(i => p.productIds!.has(i)));
  const inPromo = promos.flatMap(p => [...p.productIds!]);
  const rows = await db.execute<{ id: number }>(sql`
    select p.id from products p
    where p.status = 'active' and exists (select 1 from product_variants v where v.product_id = p.id and (not v.track_stock or v.stock > 0))
      ${inCart.length ? sql`and p.id not in (${sql.join(inCart.map(i => sql`${i}`), sql`, `)})` : sql``}
      ${only ? sql`and p.id in (${sql.join([...only].map(i => sql`${i}`), sql`, `)})` : sql``}
    order by
      ${inPromo.length ? sql`(p.id in (${sql.join(inPromo.map(i => sql`${i}`), sql`, `)})) desc,` : sql``}
      (select coalesce(sum(oi.quantity), 0) from order_items oi join orders o on o.id = oi.order_id and o.paid_at is not null where oi.product_id = p.id) desc,
      ${inCart.length ? sql`(select count(*) from product_collections a join product_collections b on a.collection_id = b.collection_id where a.product_id = p.id and b.product_id in (${sql.join(inCart.map(i => sql`${i}`), sql`, `)})) desc,` : sql``}
      p.position limit ${limit}`);
  return (await offerProducts(rows.map(r => Number(r.id)))).filter(p => !cart.has(p.id));
}

/** One card for each version of the piece that is not in the cart yet. */
async function ownLooks(ids: number[], variantIds: number[]): Promise<OfferProduct[]> {
  const has = new Set(variantIds);
  return (await offerProducts(ids)).flatMap(p => looksOf(p.variants).filter(l => !l.variants.some(x => has.has(x.v.id))).map(l => {
    const variants = l.variants.map(x => x.v), cheap = variants.reduce((a, b) => (b.priceCents < a.priceCents ? b : a));
    return { ...p, look: l.name, imageUrl: l.photo ?? p.imageUrl, priceCents: cheap.priceCents, compareAtCents: cheap.compareAtCents, variants };
  }));
}

export async function cartSuggestions(inCart: number[], variantIds: number[] = [], limit = 8): Promise<{ title: string; items: OfferProduct[] }> {
  const { recs } = (await getSettings()).offers;
  if (!recs.enabled) return { title: '', items: [] };
  const own = [...new Set(inCart)].filter(i => recs.ownOnly?.includes(i));
  const looks = own.length ? await ownLooks(own, variantIds) : [];
  if (looks.length) return { title: recs.title, items: looks.slice(0, 20) };
  const items = recs.mode === 'manual' ? (await offerProducts(recs.productIds)).filter(p => !inCart.includes(p.id)) : await autoPicks(inCart, limit);
  return { title: recs.title, items: items.slice(0, limit) };
}

/** Checkout offers that can be sold right now. */
export async function bumpViews(): Promise<BumpView[]> {
  const bumps = (await getSettings()).offers.bumps.filter(b => b.enabled);
  if (!bumps.length) return [];
  const products = await offerProducts(bumps.map(b => b.productId));
  return bumps.flatMap(b => {
    const product = products.find(p => p.id === b.productId);
    return product ? [{ id: b.id, title: b.title, text: b.text, priceCents: b.priceCents, when: b.when ?? 'other', product }] : [];
  });
}

const CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const DAY = 86_400_000;

/** Single-use coupon of a paid order (created on the first visit to the thank-you page) + suggestions. Null when turned off. */
export async function thankYouOffer(order: { id: number; paidAt: Date | null; status: string }, bought: number[]) {
  const { thanks } = (await getSettings()).offers;
  if (!order.paidAt || order.status === 'cancelled' || order.status === 'refunded') return null;
  const c = schema.coupons;
  const find = async () => (await db.select().from(c).where(eq(c.orderId, order.id)).limit(1))[0];
  let row = await find();
  if (!row) {
    // old orders opened again from an e-mail do not get a new coupon
    if (!thanks.enabled || Date.now() - order.paidAt.getTime() > 7 * DAY) return null;
    const code = `VOLTA${Array.from({ length: 7 }, () => CHARS[randomInt(CHARS.length)]).join('')}`;
    await db.insert(c).values({ code, type: 'percent', value: thanks.percent, maxUses: 1, endsAt: new Date(Date.now() + thanks.hours * 3_600_000), orderId: order.id }).onConflictDoNothing();
    row = await find();
  }
  if (!row || !row.isActive || (row.maxUses != null && row.usedCount >= row.maxUses) || !row.endsAt || row.endsAt.getTime() < Date.now()) return null;
  const extra = await db.select({ id: schema.orderItems.productId }).from(schema.orderItems).innerJoin(schema.orders, eq(schema.orders.id, schema.orderItems.orderId)).where(eq(schema.orders.parentOrderId, order.id));
  bought = [...bought, ...extra.flatMap(x => (x.id ? [x.id] : []))]; // 1-click purchases
  const items = thanks.mode === 'manual' ? (await offerProducts(thanks.productIds)).filter(p => !bought.includes(p.id)) : await autoPicks(bought, 6);
  return { code: row.code, percent: row.value, endsAt: row.endsAt.toISOString(), title: thanks.title, text: thanks.text, items: items.slice(0, 6) };
}
export type ThankYouOffer = NonNullable<Awaited<ReturnType<typeof thankYouOffer>>>;

/** Two sample pieces so the editor can show the cart and the checkout filled in when the admin's own cart is empty. */
export async function demoCart(): Promise<CartItem[]> {
  const rows = await db.select({ id: schema.products.id }).from(schema.products).where(eq(schema.products.status, 'active')).orderBy(asc(schema.products.position)).limit(6);
  return (await offerProducts(rows.map(r => r.id))).slice(0, 2).map(p => {
    const v = p.variants[0];
    return { variantId: v.id, productId: p.id, handle: p.handle, title: p.title, variantTitle: v.label, imageUrl: v.imageUrl, priceCents: v.priceCents, compareAtCents: v.compareAtCents, quantity: 1, maxStock: v.maxStock };
  });
}
