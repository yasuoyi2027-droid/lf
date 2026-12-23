import 'server-only';
// Abandoned carts and "avise-me" requests for the admin screens.
import { and, count, desc, eq, ilike, isNull, or, sql, type SQL } from 'drizzle-orm';
import { db, schema } from '@/lib/db';
import { ABANDON_MINUTES, cartUrl } from '@/lib/carts';
import { variantLabel } from '@/lib/colors';
import { orderUrl, siteUrl } from '@/lib/checkout/site';
import { RECOVERY_CODE_SQL, REVIVE_DAYS } from '@/lib/checkout/revive';
import { comeBackUrl } from '@/lib/checkout/recovery-coupon';
import { getSettings } from '@/lib/settings';
import type { SavedCartItem } from '@/lib/db/schema';

export const CARTS_PAGE = 25;
const c = schema.abandonedCarts;
const esc = (s: string) => `%${s.replace(/[%_\\]/g, m => '\\' + m)}%`;
const quiet = sql`${c.updatedAt} < now() - make_interval(mins => ${ABANDON_MINUTES})`;
const VIEWS = { abertos: 'open', recuperados: 'recovered', arquivados: 'archived' } as const;
export type CartView = keyof typeof VIEWS;

export async function listCarts(sp: Record<string, string | undefined>) {
  const view: CartView = sp.ver && sp.ver in VIEWS ? (sp.ver as CartView) : 'abertos';
  const page = Math.max(1, Math.trunc(Number(sp.page)) || 1);
  const w: SQL[] = [eq(c.status, VIEWS[view])];
  if (view === 'abertos') w.push(quiet);
  const q = sp.q?.trim();
  if (q) {
    const digits = q.replace(/\D/g, '');
    w.push(or(ilike(c.name, esc(q)), ilike(c.email, esc(q)), digits.length >= 4 ? ilike(c.phone, esc(digits)) : undefined)!);
  }
  const where = and(...w);
  const [rows, [total], [sum]] = await Promise.all([
    db.select({ cart: c, orderNumber: schema.orders.number, orderTotal: schema.orders.totalCents }).from(c).leftJoin(schema.orders, eq(schema.orders.id, c.orderId))
      .where(where).orderBy(desc(c.updatedAt)).limit(CARTS_PAGE).offset((page - 1) * CARTS_PAGE),
    db.select({ n: count() }).from(c).where(where),
    db.select({
      open: sql<number>`count(*) filter (where ${c.status} = 'open' and ${quiet})::int`,
      openCents: sql<number>`coalesce(sum(${c.subtotalCents}) filter (where ${c.status} = 'open' and ${quiet}), 0)::int`,
      recovered: sql<number>`count(*) filter (where ${c.status} = 'recovered')::int`,
      archived: sql<number>`count(*) filter (where ${c.status} = 'archived')::int`,
      recoveredCents: sql<number>`coalesce(sum(${schema.orders.totalCents}) filter (where ${schema.orders.status} in ('paid','processing','shipped','delivered')), 0)::int`,
    }).from(c).leftJoin(schema.orders, eq(schema.orders.id, c.orderId)),
  ]);
  return {
    view, page, total: total?.n ?? 0, stats: sum,
    rows: rows.map(({ cart: x, orderNumber, orderTotal }) => ({
      id: x.id, name: x.name, email: x.email, phone: x.phone, items: x.items, subtotalCents: x.subtotalCents, status: x.status, link: cartUrl(x.token),
      orderId: x.orderId, orderNumber, orderTotal, source: x.utm?.source ?? null, updatedAt: x.updatedAt.toISOString(),
      contactedAt: x.contactedAt?.toISOString() ?? null, emailSentAt: x.emailSentAt?.toISOString() ?? null, openedAt: x.openedAt?.toISOString() ?? null,
    })),
  };
}
export type CartRow = Awaited<ReturnType<typeof listCarts>>['rows'][number];

/* ---------------- Pix made and not paid ---------------- */

/** Unpaid Pix of the last days: still waiting (after 5 minutes) or expired. Not who bought something later, nor who was archived. */
const pixWaiting = sql`o.payment_method = 'pix' and o.paid_at is null and o.parent_order_id is null and o.payment_data ? 'pixExpiresAt'
  and o.created_at > now() - make_interval(days => ${REVIVE_DAYS}) and o.created_at < now() - interval '5 minutes'
  and (o.status = 'pending' or (o.status = 'cancelled' and o.payment_status = 'expired'))
  and not exists (select 1 from orders p where lower(p.email) = lower(o.email) and p.id <> o.id and (p.created_at > o.created_at or p.paid_at > o.created_at))
  and not exists (select 1 from order_events x where x.order_id = o.id and x.type = 'recovery' and x.data->>'kind' = 'archived')`;
/** Paid after a reminder left, after someone called her or after she reopened the order. */
const pixRecovered = sql`o.payment_method = 'pix' and o.paid_at is not null and o.parent_order_id is null and (o.coupon_code ~ ${RECOVERY_CODE_SQL} or exists (select 1 from order_events x where x.order_id = o.id and (
  (x.type = 'recovery' and x.data->>'kind' in ('contact', 'revived') and x.created_at < o.paid_at)
  or (x.type = 'email' and x.data->>'kind' = 'recovery' and (x.data->'mails'->0->>'at')::timestamptz < o.paid_at))))`;

type PixRaw = {
  id: number; number: number; name: string; email: string; phone: string | null; public_token: string; total_cents: number; status: string; created_at: string; expires_at: string | null; source: string | null;
  contacted_at: string | null; revived: boolean; off: boolean; sent: number; next_at: string | null; paid_at: string | null; items: SavedCartItem[];
  used_coupon: boolean; coupon_percent: number | null; coupon_live: boolean; bought_with_coupon: boolean;
};
export async function listUnpaidPix(sp: Record<string, string | undefined>, recovered = false) {
  const page = Math.max(1, Math.trunc(Number(sp.page)) || 1);
  const base = recovered ? pixRecovered : pixWaiting;
  const { recovery } = (await getSettings()).offers;
  const q = sp.q?.trim(), digits = q?.replace(/\D/g, '') ?? '';
  const search = q ? sql`and (o.name ilike ${esc(q)} or o.email ilike ${esc(q)} or o.number::text = ${digits || '-'} ${digits.length >= 4 ? sql`or o.phone ilike ${esc(digits)}` : sql``})` : sql``;
  const [rows, [total]] = await Promise.all([
    db.execute<PixRaw>(sql`
      select o.id, o.number, o.name, o.email, o.phone, o.public_token, o.total_cents, o.status, o.created_at, o.paid_at, o.payment_data->>'pixExpiresAt' as expires_at, o.utm->>'source' as source,
        (select max(x.created_at) from order_events x where x.order_id = o.id and x.type = 'recovery' and x.data->>'kind' = 'contact') as contacted_at,
        exists (select 1 from order_events x where x.order_id = o.id and x.type = 'recovery' and x.data->>'kind' = 'revived') as revived,
        exists (select 1 from order_events x where x.order_id = o.id and x.type = 'recovery' and x.data->>'kind' = 'off') as off,
        (select count(*)::int from order_events x, jsonb_array_elements(x.data->'mails') m where x.order_id = o.id and x.type = 'email' and x.data->>'kind' = 'recovery'
          and (m->>'at')::timestamptz < least(now(), coalesce((x.data->>'stopped')::timestamptz, now()))) as sent,
        (select min((m->>'at')::timestamptz) from order_events x, jsonb_array_elements(x.data->'mails') m where x.order_id = o.id and x.type = 'email' and x.data->>'kind' = 'recovery'
          and x.data->>'stopped' is null and (m->>'at')::timestamptz > now()) as next_at,
        coalesce(o.coupon_code ~ ${RECOVERY_CODE_SQL}, false) as used_coupon,
        (select c.value from coupons c where c.order_id = o.id and c.code ~ ${RECOVERY_CODE_SQL}) as coupon_percent,
        exists (select 1 from coupons c where c.order_id = o.id and c.code ~ ${RECOVERY_CODE_SQL} and c.starts_at < now() and c.ends_at > now() and c.used_count = 0) as coupon_live,
        exists (select 1 from orders p where lower(p.email) = lower(o.email) and p.id <> o.id and p.paid_at > now() - interval '60 days' and p.coupon_code ~ ${RECOVERY_CODE_SQL}) as bought_with_coupon,
        (select coalesce(json_agg(json_build_object('variantId', i.id, 'title', i.title, 'quantity', i.quantity, 'imageUrl', i.image_url, 'variantTitle', i.variant_title) order by i.id), '[]'::json) from order_items i where i.order_id = o.id) as items
      from orders o where ${base} ${search} order by ${recovered ? sql`o.paid_at` : sql`o.created_at`} desc limit ${CARTS_PAGE} offset ${(page - 1) * CARTS_PAGE}`),
    db.execute<{ n: number }>(sql`select count(*)::int as n from orders o where ${base} ${search}`),
  ]);
  const iso = (d: string | null) => (d ? new Date(d).toISOString() : null);
  return {
    page, total: Number(total?.n ?? 0),
    rows: [...rows].map(r => ({
      id: Number(r.id), number: Number(r.number), name: r.name, email: r.email, phone: r.phone, link: orderUrl(r.public_token), totalCents: Number(r.total_cents),
      waiting: r.status === 'pending' && (!r.expires_at || new Date(r.expires_at).getTime() > Date.now()), createdAt: iso(r.created_at)!, expiresAt: iso(r.expires_at), source: r.source, contactedAt: iso(r.contacted_at), revived: r.revived, off: r.off,
      sent: Number(r.sent), nextAt: iso(r.next_at), paidAt: iso(r.paid_at), items: r.items,
      usedCoupon: r.used_coupon, couponLive: r.coupon_live,
      /** % she can get now by WhatsApp. Never while the Pix still works, nor twice. */
      coupon: recovery.enabled && !r.paid_at && !r.used_coupon && !r.bought_with_coupon && r.expires_at && new Date(r.expires_at).getTime() < Date.now() ? Number(r.coupon_percent ?? recovery.percent) : null,
      couponLink: comeBackUrl(r.public_token),
    })),
  };
}
export type PixRow = Awaited<ReturnType<typeof listUnpaidPix>>['rows'][number];

export async function pixStats() {
  const [r] = await db.execute<{ open: number; open_cents: number; recovered: number; recovered_cents: number }>(sql`select
    (select count(*)::int from orders o where ${pixWaiting}) as open, (select coalesce(sum(o.total_cents), 0)::int from orders o where ${pixWaiting}) as open_cents,
    (select count(*)::int from orders o where ${pixRecovered}) as recovered, (select coalesce(sum(o.total_cents), 0)::int from orders o where ${pixRecovered} and o.status <> 'refunded') as recovered_cents`);
  return { open: Number(r?.open ?? 0), openCents: Number(r?.open_cents ?? 0), recovered: Number(r?.recovered ?? 0), recoveredCents: Number(r?.recovered_cents ?? 0) };
}

/** Badges of the side menu: carts nobody called yet + WhatsApp requests whose product is back. */
export async function recoveryCounts() {
  const [[carts], [alerts], [pix]] = await Promise.all([
   
    db.select({ n: count() }).from(c).where(and(eq(c.status, 'open'), quiet, isNull(c.contactedAt))),
    db.execute<{ n: number }>(sql`select count(*)::int as n from stock_alerts a join product_variants v on v.id = a.variant_id join products p on p.id = a.product_id
      where a.notified_at is null and a.channel = 'whatsapp' and p.status = 'active' and (v.stock > 0 or not v.track_stock)`),
    db.execute<{ n: number }>(sql`select count(*)::int as n from orders o where ${pixWaiting} and not exists (select 1 from order_events x where x.order_id = o.id and x.type = 'recovery' and x.data->>'kind' = 'contact')`),
  ]);
  return { carts: (carts?.n ?? 0) + Number(pix?.n ?? 0), alerts: Number(alerts?.n ?? 0) };
}

export type AlertPerson = { id: number; channel: 'email' | 'whatsapp'; contact: string; createdAt: string; notifiedAt: string | null };
export type AlertGroup = { variantId: number; productId: number; title: string; variant: string; image: string | null; stock: number; back: boolean; link: string; people: AlertPerson[] };

/** Requests grouped by variant: what is back in stock first, then the most wanted. */
export async function listAlerts(done: boolean) {
  const [rows, [n]] = await Promise.all([
    db.execute<{ variant_id: number; product_id: number; title: string; handle: string; options: string[]; image: string | null; stock: number; back: boolean; people: AlertPerson[] }>(sql`
      select v.id as variant_id, p.id as product_id, p.title, p.handle, v.option_values as options, v.stock, (p.status = 'active' and (v.stock > 0 or not v.track_stock)) as back,
        (select i.url from product_images i where i.product_id = p.id order by (i.position = coalesce(v.image_position, 1)) desc, i.position limit 1) as image,
        json_agg(json_build_object('id', a.id, 'channel', a.channel, 'contact', a.contact, 'createdAt', a.created_at, 'notifiedAt', a.notified_at) order by a.created_at) as people
      from stock_alerts a join product_variants v on v.id = a.variant_id join products p on p.id = a.product_id
      where ${done ? sql`a.notified_at is not null` : sql`a.notified_at is null`}
      group by v.id, p.id order by back desc, count(*) desc, max(a.created_at) desc limit 200`),
    db.execute<{ waiting: number; done: number }>(sql`select count(*) filter (where notified_at is null)::int as waiting, count(*) filter (where notified_at is not null)::int as done from stock_alerts`),
  ]);
  const groups: AlertGroup[] = [...rows].map(r => ({
    variantId: Number(r.variant_id), productId: Number(r.product_id), title: r.title, variant: variantLabel(r.options), image: r.image, stock: Number(r.stock), back: r.back,
    link: siteUrl(`/produtos/${r.handle}/`), people: r.people,
  }));
  return { groups, waiting: Number(n?.waiting ?? 0), done: Number(n?.done ?? 0) };
}
