import 'server-only';
import { sql, type SQL } from 'drizzle-orm';
import { db } from '@/lib/db';

const TZ = 'America/Sao_Paulo';
const PAID = sql.raw(`('paid','processing','shipped','delivered')`);

export type Gran = 'hour' | 'day' | 'week' | 'month';
export type CompareMode = 'prev' | 'yoy' | 'none';
export type Period = {
  key: string; label: string; from: string; to: string; days: number; gran: Gran;
  cmp: CompareMode; cmpFrom: string; cmpTo: string; cmpLabel: string;
};

const ymd = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d);
const addDays = (s: string, n: number) => { const d = new Date(s + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const minusYear = (s: string) => { const [y, m, d] = s.split('-').map(Number); const last = new Date(Date.UTC(y - 1, m, 0)).getUTCDate(); return `${y - 1}-${String(m).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`; };
const diffDays = (a: string, b: string) => Math.round((new Date(b + 'T12:00:00Z').getTime() - new Date(a + 'T12:00:00Z').getTime()) / 86400000);
const isDate = (s?: string) => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(new Date(s + 'T12:00:00Z').getTime());
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const short = (s: string) => `${Number(s.slice(8))} ${MONTHS[Number(s.slice(5, 7)) - 1]}`;
const rangeLabel = (a: string, b: string) => (a === b ? short(a) + ' ' + a.slice(0, 4) : `${short(a)} – ${short(b)} ${b.slice(0, 4)}`);

/** Reads ?p=&de=&ate=&cmp= into a period + comparison period. */
export function resolvePeriod(p?: string, de?: string, ate?: string, cmpRaw?: string): Period {
  const today = ymd(new Date());
  let key = p ?? '30', label: string, from: string, to: string;
  if (p === 'custom' && isDate(de) && isDate(ate)) {
    [from, to] = de! <= ate! ? [de!, ate!] : [ate!, de!];
    if (to > today) to = today;
    if (from > to) from = to;
    if (diffDays(from, to) > 731) from = addDays(to, -731);
    label = rangeLabel(from, to);
  } else if (p === 'hoje') { from = to = today; label = 'Hoje'; }
  else if (p === 'ontem') { from = to = addDays(today, -1); label = 'Ontem'; }
  else if (p === 'mes') { from = today.slice(0, 8) + '01'; to = today; label = 'Este mês'; }
  else if (p === 'mes-passado') { to = addDays(today.slice(0, 8) + '01', -1); from = to.slice(0, 8) + '01'; label = 'Mês passado'; }
  else if (p === 'ano') { from = today.slice(0, 5) + '01-01'; to = today; label = 'Este ano'; }
  else {
    const n = p === '7' ? 7 : p === '90' ? 90 : 30;
    key = String(n); from = addDays(today, -(n - 1)); to = today; label = `Últimos ${n} dias`;
  }
  const days = diffDays(from, to) + 1;
  const gran: Gran = days === 1 ? 'hour' : days <= 92 ? 'day' : days <= 200 ? 'week' : 'month';
  const cmp: CompareMode = cmpRaw === 'yoy' || cmpRaw === 'none' ? cmpRaw : 'prev';
  let cmpFrom: string, cmpTo: string;
  if (cmp === 'yoy') { cmpFrom = minusYear(from); cmpTo = minusYear(to); }
  else if (key === 'mes' || key === 'mes-passado') {
    // month vs. the previous month (same number of days from day 1)
    const prevEnd = addDays(from, -1); cmpFrom = prevEnd.slice(0, 8) + '01';
    cmpTo = addDays(cmpFrom, Math.min(days, diffDays(cmpFrom, prevEnd) + 1) - 1);
  } else { cmpTo = addDays(from, -1); cmpFrom = addDays(cmpTo, -(days - 1)); }
  const cmpLabel = cmp === 'none' ? '' : key === 'hoje' && cmp === 'prev' ? 'ontem' : key === 'ontem' && cmp === 'prev' ? 'anteontem' : cmp === 'yoy' ? 'ano passado' : 'período anterior';
  return { key, label, from, to, days, gran, cmp, cmpFrom, cmpTo, cmpLabel };
}

const inRange = (col: SQL, from: string, to: string) =>
  sql`${col} >= (${from}::date)::timestamp at time zone ${TZ} and ${col} < (${to}::date + 1)::timestamp at time zone ${TZ}`;

export type Kpis = {
  revenue: number; orders: number; avgTicket: number; sessions: number;
  funnel: { sessions: number; productView: number; addToCart: number; beginCheckout: number; purchase: number };
  conversion: number; addToCartRate: number; checkoutRate: number;
};

/** A 1-click purchase (parent_order_id) adds to the value of its order: it is not one more order. */
async function kpis(from: string, to: string): Promise<Kpis> {
  const [[sales], [funnel], [purchase]] = await Promise.all([
    db.execute<{ orders: number; revenue: number }>(sql`
      select count(*) filter (where parent_order_id is null)::int as orders, coalesce(sum(total_cents), 0)::bigint as revenue
      from orders where status in ${PAID} and ${inRange(sql`paid_at`, from, to)}`),
    db.execute<{ sessions: number; product_view: number; add_to_cart: number; begin_checkout: number }>(sql`
      select count(distinct session_id)::int as sessions,
        count(distinct session_id) filter (where type = 'product_view')::int as product_view,
        count(distinct session_id) filter (where type = 'add_to_cart')::int as add_to_cart,
        count(distinct session_id) filter (where type = 'begin_checkout')::int as begin_checkout
      from analytics_events where ${inRange(sql`created_at`, from, to)}`),
    db.execute<{ n: number }>(sql`
      select count(distinct sid)::int as n from (
        select session_id as sid from analytics_events where type = 'purchase' and ${inRange(sql`created_at`, from, to)}
        union select session_id from orders where session_id is not null and status in ${PAID} and ${inRange(sql`paid_at`, from, to)}
      ) x`),
  ]);
  const sessions = Number(funnel?.sessions ?? 0);
  const orders = Number(sales?.orders ?? 0);
  const revenue = Number(sales?.revenue ?? 0);
  const purchaseSessions = sessions ? Math.min(Number(purchase?.n ?? 0), sessions) : Number(purchase?.n ?? 0);
  const atc = Number(funnel?.add_to_cart ?? 0), chk = Number(funnel?.begin_checkout ?? 0);
  return {
    revenue, orders, avgTicket: orders ? Math.round(revenue / orders) : 0, sessions,
    funnel: { sessions, productView: Number(funnel?.product_view ?? 0), addToCart: atc, beginCheckout: chk, purchase: purchaseSessions },
    conversion: sessions ? (purchaseSessions / sessions) * 100 : 0,
    addToCartRate: sessions ? (atc / sessions) * 100 : 0,
    checkoutRate: sessions ? (chk / sessions) * 100 : 0,
  };
}

export type Bucket = { t: string; revenue: number; orders: number; sessions: number; atc: number; checkout: number; purchase: number };

const STEP: Record<Gran, string> = { hour: '1 hour', day: '1 day', week: '1 week', month: '1 month' };

/** Metrics per hour/day/week/month (local time). `t` is the bucket start "YYYY-MM-DDTHH". */
async function series(from: string, to: string, gran: Gran): Promise<Bucket[]> {
  const g = sql.raw(`'${gran}'`);
  const step = sql.raw(`interval '${STEP[gran]}'`);
  const bucket = (col: SQL) => sql`date_trunc(${g}, ${col} at time zone ${TZ})`;
  const rows = await db.execute<{ t: string; revenue: number; orders: number; sessions: number; atc: number; checkout: number; purchase: number }>(sql`
    with b as (
      select gs as t from generate_series(date_trunc(${g}, ${from}::date::timestamp), ${to}::date::timestamp + interval '1 day' - interval '1 second', ${step}) gs
    ),
    o as (
      select ${bucket(sql`paid_at`)} as t, sum(total_cents)::bigint as revenue, count(*) filter (where parent_order_id is null)::int as orders
      from orders where status in ${PAID} and ${inRange(sql`paid_at`, from, to)} group by 1
    ),
    s as (
      select ${bucket(sql`created_at`)} as t, count(distinct session_id)::int as sessions,
        count(distinct session_id) filter (where type = 'add_to_cart')::int as atc,
        count(distinct session_id) filter (where type = 'begin_checkout')::int as checkout,
        count(distinct session_id) filter (where type = 'purchase')::int as purchase
      from analytics_events where ${inRange(sql`created_at`, from, to)} group by 1
    )
    select to_char(b.t, 'YYYY-MM-DD"T"HH24') as t, coalesce(o.revenue, 0)::bigint as revenue, coalesce(o.orders, 0)::int as orders,
      coalesce(s.sessions, 0)::int as sessions, coalesce(s.atc, 0)::int as atc, coalesce(s.checkout, 0)::int as checkout, coalesce(s.purchase, 0)::int as purchase
    from b left join o on o.t = b.t left join s on s.t = b.t order by b.t`);
  return [...rows].map(r => ({
    t: r.t, revenue: Number(r.revenue), orders: Number(r.orders), sessions: Number(r.sessions),
    atc: Number(r.atc), checkout: Number(r.checkout), purchase: Number(r.purchase),
  }));
}

export type UtmRow = { source: string; medium: string; campaign: string; sessions: number; orders: number; revenue: number };

function normSource(s: string | null | undefined): string {
  const v = (s ?? '').trim().toLowerCase();
  if (!v) return '(direto)';
  if (/(^|\.)instagram\.com$|^ig$|^instagram/.test(v)) return 'instagram';
  if (/(^|\.)facebook\.com$|^fb$|^facebook|^meta/.test(v)) return 'facebook';
  if (/(^|\.)google\./.test(v) || v === 'google') return 'google';
  if (/(^|\.)tiktok\.com$|^tiktok/.test(v)) return 'tiktok';
  if (/whatsapp|^wa$/.test(v)) return 'whatsapp';
  return v;
}

async function utmTable(from: string, to: string): Promise<UtmRow[]> {
  const [sessions, orders] = await Promise.all([
    db.execute<{ source: string | null; medium: string | null; campaign: string | null; n: number }>(sql`
      with s as (
        select session_id,
          (array_agg(utm_source order by created_at) filter (where utm_source is not null))[1] as source,
          (array_agg(utm_medium order by created_at) filter (where utm_medium is not null))[1] as medium,
          (array_agg(utm_campaign order by created_at) filter (where utm_campaign is not null))[1] as campaign
        from analytics_events where ${inRange(sql`created_at`, from, to)} group by session_id
      )
      select source, medium, campaign, count(*)::int as n from s group by 1, 2, 3`),
    db.execute<{ source: string | null; medium: string | null; campaign: string | null; n: number; revenue: number }>(sql`
      select utm->>'source' as source, utm->>'medium' as medium, utm->>'campaign' as campaign, count(*)::int as n, sum(total_cents)::bigint as revenue
      from orders where status in ${PAID} and ${inRange(sql`paid_at`, from, to)} group by 1, 2, 3`),
  ]);
  const map = new Map<string, UtmRow>();
  const get = (s: string | null, m: string | null, c: string | null) => {
    const source = normSource(s), medium = (m ?? '').trim().toLowerCase() || '—', campaign = (c ?? '').trim() || '—';
    const k = `${source}|${medium}|${campaign}`;
    if (!map.has(k)) map.set(k, { source, medium, campaign, sessions: 0, orders: 0, revenue: 0 });
    return map.get(k)!;
  };
  for (const r of sessions) get(r.source, r.medium, r.campaign).sessions += Number(r.n);
  for (const r of orders) { const row = get(r.source, r.medium, r.campaign); row.orders += Number(r.n); row.revenue += Number(r.revenue); }
  return [...map.values()].sort((a, b) => b.revenue - a.revenue || b.sessions - a.sessions);
}

async function topProducts(from: string, to: string) {
  const rows = await db.execute<{ product_id: number | null; title: string; qty: number; revenue: number; image: string | null }>(sql`
    select oi.product_id, max(oi.title) as title, sum(oi.quantity)::int as qty, sum(oi.quantity * oi.price_cents)::bigint as revenue,
      coalesce((select url from product_images i where i.product_id = oi.product_id order by position limit 1), max(oi.image_url)) as image
    from order_items oi join orders o on o.id = oi.order_id
    where o.status in ${PAID} and ${inRange(sql`o.paid_at`, from, to)}
    group by oi.product_id, case when oi.product_id is null then oi.title end
    order by revenue desc limit 5`);
  return [...rows].map(r => ({ productId: r.product_id, title: r.title, qty: Number(r.qty), revenue: Number(r.revenue), image: r.image }));
}

async function recentOrders() {
  const rows = await db.execute<{ id: number; number: number; name: string; status: string; payment_status: string; total_cents: number; created_at: string; items: number }>(sql`
    select id, number, name, status, payment_status, total_cents, created_at,
      (select coalesce(sum(quantity),0)::int from order_items where order_id = orders.id) as items
    from orders order by created_at desc limit 6`);
  return [...rows].map(r => ({ ...r, total_cents: Number(r.total_cents), created_at: new Date(r.created_at).toISOString() }));
}

async function lowStock() {
  const [rows, [total]] = await Promise.all([
    db.execute<{ product_id: number; title: string; variant: string; stock: number; image: string | null }>(sql`
      select p.id as product_id, p.title, array_to_string(v.option_values, ' / ') as variant, v.stock,
        (select url from product_images i where i.product_id = p.id order by position limit 1) as image
      from product_variants v join products p on p.id = v.product_id
      where p.status = 'active' and v.track_stock and v.stock <= 2
      order by v.stock asc, p.title limit 6`),
    db.execute<{ n: number }>(sql`
      select count(*)::int as n from product_variants v join products p on p.id = v.product_id where p.status = 'active' and v.track_stock and v.stock <= 2`),
  ]);
  return { rows: [...rows], total: Number(total?.n ?? 0) };
}

export async function getDashboard(per: Period) {
  const withCmp = per.cmp !== 'none';
  const [cur, before, curSeries, cmpSeries, utm, top, recent, low] = await Promise.all([
    kpis(per.from, per.to), withCmp ? kpis(per.cmpFrom, per.cmpTo) : Promise.resolve(null),
    series(per.from, per.to, per.gran), withCmp ? series(per.cmpFrom, per.cmpTo, per.gran) : Promise.resolve(null),
    utmTable(per.from, per.to), topProducts(per.from, per.to), recentOrders(), lowStock(),
  ]);
  return { cur, before, series: curSeries, cmpSeries, utm, top, recent, low };
}

/** Sessions with any event in the last 5 minutes (for "pessoas na loja agora"). */
export async function liveVisitors() {
  const [[row], pages] = await Promise.all([
    db.execute<{ n: number; carts: number; checkout: number }>(sql`
      select count(distinct session_id)::int as n,
        count(distinct session_id) filter (where type = 'add_to_cart')::int as carts,
        count(distinct session_id) filter (where type = 'begin_checkout')::int as checkout
      from analytics_events where created_at > now() - interval '5 minutes'`),
    db.execute<{ path: string; n: number }>(sql`
      select path, count(distinct session_id)::int as n from analytics_events
      where created_at > now() - interval '5 minutes' and type = 'page_view' and path is not null group by path order by n desc limit 3`),
  ]);
  return { now: Number(row?.n ?? 0), carts: Number(row?.carts ?? 0), checkout: Number(row?.checkout ?? 0), pages: [...pages].map(p => ({ path: p.path, n: Number(p.n) })) };
}
