import 'server-only';
// Ofertas: promotions with their results and how much each offer sold in the last 30 days (paid orders only).
import { desc, eq, sql } from 'drizzle-orm';
import { db, schema } from '@/lib/db';
import { offerProducts } from '@/lib/offers';
import { KIT_DEFAULTS, type KitConfig, type OfferProduct } from '@/lib/offers/types';
import { getSettings } from '@/lib/settings';
import type { PromotionInput } from '../offer-utils';

const ymd = (d: Date | null) => (d ? new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(d) : null);
const PAID = sql.raw(`o.paid_at is not null and o.status not in ('cancelled','refunded')`);

export type PromotionListRow = PromotionInput & { id: number; orders: number; revenue: number; given: number };

export function promotionInput(p: typeof schema.promotions.$inferSelect, kit?: Partial<KitConfig>): PromotionInput & { id: number } {
  return {
    id: p.id, name: p.name, kind: p.kind, qty: p.qty, value: p.value, scope: p.scope, collectionIds: p.collectionIds, productIds: p.productIds,
    maxTimes: p.maxTimes, bannerUrl: p.bannerUrl, bannerMobileUrl: p.bannerMobileUrl, startsAt: ymd(p.startsAt), endsAt: ymd(p.endsAt), isActive: p.isActive, kit: { ...KIT_DEFAULTS, ...kit },
  };
}

export async function listPromotions(): Promise<PromotionListRow[]> {
  const [{ offers: { kits } }, rows, res] = await Promise.all([
    getSettings(),
    db.select().from(schema.promotions).orderBy(desc(schema.promotions.isActive), desc(schema.promotions.id)),
    db.execute<{ id: number; orders: number; revenue: string; given: string }>(sql`
      select (d->>'id')::int id, count(distinct o.id)::int orders, sum(o.total_cents)::bigint revenue, sum((d->>'cents')::int)::bigint given
      from orders o, jsonb_array_elements(o.discounts) d where ${PAID} and d->>'kind' = 'promo' and d->>'id' is not null group by 1`),
  ]);
  const by = new Map([...res].map(r => [Number(r.id), r]));
  return rows.map(p => { const r = by.get(p.id); return { ...promotionInput(p, kits[p.id]), orders: r?.orders ?? 0, revenue: Number(r?.revenue ?? 0), given: Number(r?.given ?? 0) }; });
}

export type OfferResults = {
  orders: number; ticket: number; prevTicket: number | null; pieces: number;
  promo: { orders: number }; bar: { orders: number }; bump: { orders: number; cents: number }; upsell: { seen: number; orders: number; cents: number }; thanks: { made: number; used: number; cents: number };
};

export async function offerResults(days = 30): Promise<OfferResults> {
  const since = sql`now() - make_interval(days => ${days})`;
  const [a] = [...await db.execute<Record<string, string | null>>(sql`
    with cur as (select o.* from orders o where ${PAID} and o.paid_at >= ${since})
    -- a 1-click purchase raises the value of the order it belongs to: it is not one more order
    select count(*) filter (where parent_order_id is null) orders, round(sum(total_cents)::numeric / nullif(count(*) filter (where parent_order_id is null), 0)) ticket,
      (select round(sum(o.total_cents)::numeric / nullif(count(*) filter (where o.parent_order_id is null), 0)) from orders o where ${PAID} and o.paid_at >= now() - make_interval(days => ${days * 2}) and o.paid_at < ${since}) prev,
      (select coalesce(sum(i.quantity),0) from order_items i join cur on cur.id = i.order_id) pieces,
      count(*) filter (where discounts @> '[{"kind":"promo"}]') promo, count(*) filter (where discounts @> '[{"kind":"goal"}]') goal,
      (select count(distinct i.order_id) from order_items i join cur on cur.id = i.order_id where i.offer like 'bump:%') bump_orders,
      (select coalesce(sum(i.quantity * i.price_cents),0) from order_items i join cur on cur.id = i.order_id where i.offer like 'bump:%') bump_cents,
      (select count(distinct e.order_id) from order_events e where e.type = 'upsell' and e.created_at >= ${since}) upsell_seen,
      (select count(*) from cur where parent_order_id is not null) upsell_orders, (select coalesce(sum(total_cents),0) from cur where parent_order_id is not null) upsell_cents,
      (select count(*) from coupons c where c.order_id is not null and c.code like 'VOLTA%' and c.created_at >= ${since}) made,
      (select count(*) from cur join coupons c on c.code = upper(cur.coupon_code) and c.order_id is not null and c.code like 'VOLTA%') used,
      (select coalesce(sum(cur.total_cents),0) from cur join coupons c on c.code = upper(cur.coupon_code) and c.order_id is not null and c.code like 'VOLTA%') thanks_cents
    from cur`)];
  const n = (k: string) => Number(a?.[k] ?? 0);
  return {
    orders: n('orders'), ticket: n('ticket'), prevTicket: a?.prev == null ? null : n('prev'), pieces: n('pieces'),
    promo: { orders: n('promo') }, bar: { orders: n('goal') }, bump: { orders: n('bump_orders'), cents: n('bump_cents') }, upsell: { seen: n('upsell_seen'), orders: n('upsell_orders'), cents: n('upsell_cents') },
    thanks: { made: n('made'), used: n('used'), cents: n('thanks_cents') },
  };
}

/** Collections (with depth) and the active products in each one, subcollections included. */
export async function promoCollections(): Promise<{ id: number; title: string; depth: number; isVisible: boolean; productIds: number[] }[]> {
  const [cols, links] = await Promise.all([
    db.select({ id: schema.collections.id, title: schema.collections.title, parentId: schema.collections.parentId, isVisible: schema.collections.isVisible }).from(schema.collections).orderBy(schema.collections.position, schema.collections.id),
    db.execute<{ root: number; ids: number[] }>(sql`
      with recursive t as (select id root, id from collections union select t.root, c.id from collections c join t on c.parent_id = t.id)
      select t.root, array_agg(distinct pc.product_id) ids from t join product_collections pc on pc.collection_id = t.id join products p on p.id = pc.product_id and p.status = 'active' group by 1`),
  ]);
  const by = new Map([...links].map(l => [Number(l.root), l.ids.map(Number)]));
  const out: { id: number; title: string; depth: number; isVisible: boolean; productIds: number[] }[] = [];
  const walk = (parent: number | null, depth: number) => {
    for (const c of cols) if (c.parentId === parent && !out.some(o => o.id === c.id)) { out.push({ id: c.id, title: c.title, depth, isVisible: c.isVisible, productIds: by.get(c.id) ?? [] }); walk(c.id, depth + 1); }
  };
  walk(null, 0);
  for (const c of cols) if (!out.some(o => o.id === c.id)) out.push({ id: c.id, title: c.title, depth: 0, isVisible: c.isVisible, productIds: by.get(c.id) ?? [] });
  return out;
}

/** A few real pieces for the previews. */
export async function sampleOfferProducts(ids: number[], limit = 4): Promise<OfferProduct[]> {
  const list = ids.length ? ids : (await db.select({ id: schema.products.id }).from(schema.products).where(eq(schema.products.status, 'active')).orderBy(schema.products.position).limit(limit * 3)).map(r => r.id);
  return (await offerProducts(list)).slice(0, limit);
}
