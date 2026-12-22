import 'server-only';
// Rastreios: what must be posted, what is on the way (and late) and what arrived.
import { and, count, desc, eq, ilike, inArray, isNull, or, sql, type SQL } from 'drizzle-orm';
import { cache } from 'react';
import { db, schema } from '@/lib/db';
import { siteUrl } from '@/lib/checkout/site';

const o = schema.orders;
export type TrackTab = 'enviar' | 'caminho' | 'atrasados' | 'entregues';
export const TRACK_TABS: TrackTab[] = ['enviar', 'caminho', 'atrasados', 'entregues'];
export const TRACK_PAGE = 50;

/** Date `days` working days after `from` (Mon-Fri; holidays are not counted). */
export function dueDate(from: Date, days: number): Date {
  const d = new Date(from);
  for (let left = days; left > 0;) { d.setUTCDate(d.getUTCDate() + 1); if (d.getUTCDay() % 6 !== 0) left--; }
  return d;
}
const due = (r: { paidAt: Date | null; shipping: { days?: number | null } | null }) => (r.paidAt && r.shipping?.days ? dueDate(r.paidAt, r.shipping.days) : null);
const DAY = 86_400_000;
const isLate = (d: Date | null) => !!d && d.getTime() + DAY < Date.now();

/** Orders on the way past the promised date. */
const lateIds = cache(async (): Promise<number[]> => {
  const rows = await db.select({ id: o.id, paidAt: o.paidAt, shipping: o.shipping }).from(o).where(eq(o.status, 'shipped')).orderBy(o.paidAt).limit(1000);
  return rows.filter(r => isLate(due(r))).map(r => r.id);
});
export const lateCount = async () => (await lateIds()).length;

export type TrackRow = {
  id: number; number: number; name: string; phone: string | null; city: string; pieces: number; carrier: string; status: string;
  code: string | null; url: string | null; link: string; since: string | null; due: string | null; late: boolean;
  /** numbers of the paid orders that go in the same box (1-click purchases) */
  together: number[];
};

export async function listTracking(tab: TrackTab, q: string, page: number): Promise<{ rows: TrackRow[]; total: number; counts: Record<TrackTab, number>; noCode: number }> {
  const late = await lateIds();
  const where: Record<TrackTab, SQL | undefined> = {
    enviar: inArray(o.status, ['paid', 'processing']), caminho: eq(o.status, 'shipped'),
    atrasados: late.length ? inArray(o.id, late) : sql`false`, entregues: eq(o.status, 'delivered'),
  };
  const term = q.trim().slice(0, 80);
  const like = `%${term.replace(/[\\%_]/g, m => '\\' + m)}%`;
  const num = /^#?\d{1,9}$/.test(term) ? Number(term.replace('#', '')) : null;
  const search = term ? or(ilike(o.name, like), ilike(o.email, like), ilike(o.trackingCode, like), num != null ? eq(o.number, num) : undefined) : undefined;
  const cond = and(where[tab], search);
  // oldest first when there is something to do, newest first when it is history
  const order = tab === 'entregues' ? [desc(o.deliveredAt)] : tab === 'enviar' ? [o.paidAt, o.id] : [sql`${o.shippedAt} asc nulls last`, o.id];
  const [rows, [total], groups, [noCode]] = await Promise.all([
    db.select({
      id: o.id, number: o.number, name: o.name, email: o.email, phone: o.phone, address: o.shippingAddress, shipping: o.shipping, status: o.status, code: o.trackingCode, url: o.trackingUrl,
      paidAt: o.paidAt, shippedAt: o.shippedAt, deliveredAt: o.deliveredAt, pieces: sql<number>`(select coalesce(sum(quantity),0)::int from order_items i where i.order_id = orders.id)`,
      together: sql<number[]>`(select coalesce(json_agg(b.number order by b.number), '[]'::json) from orders b where b.id <> orders.id and b.status in ('paid','processing') and (b.parent_order_id = orders.id or b.id = orders.parent_order_id or b.parent_order_id = orders.parent_order_id))`,
    }).from(o).where(cond).orderBy(...order).limit(TRACK_PAGE).offset((page - 1) * TRACK_PAGE),
    db.select({ n: count() }).from(o).where(cond),
    db.select({ status: o.status, n: count() }).from(o).where(inArray(o.status, ['paid', 'processing', 'shipped', 'delivered'])).groupBy(o.status),
    db.select({ n: count() }).from(o).where(and(eq(o.status, 'shipped'), isNull(o.trackingCode))),
  ]);
  const n = (...s: string[]) => groups.filter(g => s.includes(g.status)).reduce((a, g) => a + g.n, 0);
  return {
    total: total?.n ?? 0, noCode: noCode?.n ?? 0,
    counts: { enviar: n('paid', 'processing'), caminho: n('shipped'), atrasados: late.length, entregues: n('delivered') },
    rows: rows.map(r => {
      const d = due(r);
      const since = tab === 'enviar' ? r.paidAt : tab === 'entregues' ? r.deliveredAt : r.shippedAt;
      return {
        id: r.id, number: r.number, name: r.name, phone: r.phone, city: [r.address.city, r.address.state].filter(Boolean).join('/'), pieces: r.pieces, status: r.status,
        carrier: r.shipping ? `${r.shipping.carrier} ${r.shipping.name}` : 'Entrega', code: r.code, url: r.url,
        link: siteUrl(`/rastreio/?numero=${r.number}&email=${encodeURIComponent(r.email)}`),
        since: since?.toISOString() ?? null, due: d?.toISOString() ?? null, late: r.status !== 'delivered' && isLate(d), together: tab === 'enviar' ? r.together : [],
      };
    }),
  };
}
