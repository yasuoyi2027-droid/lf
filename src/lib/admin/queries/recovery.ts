import 'server-only';
// Abandoned carts and "avise-me" requests for the admin screens.
import { and, count, desc, eq, ilike, isNull, or, sql, type SQL } from 'drizzle-orm';
import { db, schema } from '@/lib/db';
import { ABANDON_MINUTES, cartUrl } from '@/lib/carts';
import { variantLabel } from '@/lib/colors';
import { siteUrl } from '@/lib/checkout/site';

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

/** Badges of the side menu: carts nobody called yet + WhatsApp requests whose product is back. */
export async function recoveryCounts() {
  const [[carts], [alerts]] = await Promise.all([
    db.select({ n: count() }).from(c).where(and(eq(c.status, 'open'), quiet, isNull(c.contactedAt))),
    db.execute<{ n: number }>(sql`select count(*)::int as n from stock_alerts a join product_variants v on v.id = a.variant_id join products p on p.id = a.product_id
      where a.notified_at is null and a.channel = 'whatsapp' and p.status = 'active' and (v.stock > 0 or not v.track_stock)`),
  ]);
  return { carts: carts?.n ?? 0, alerts: Number(alerts?.n ?? 0) };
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
