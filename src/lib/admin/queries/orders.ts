import 'server-only';
import { and, asc, count, desc, eq, gt, ilike, inArray, lt, or, sql, type SQL } from 'drizzle-orm';
import { db, schema } from '@/lib/db';

const o = schema.orders;
export const PAGE_SIZE = 25;
export type OrderFilters = { view?: string; status?: string; pay?: string; method?: string; de?: string; ate?: string; q?: string; origem?: string; page?: string };

/** Saved views (Shopify-style tabs). */
export const ORDER_VIEWS: Record<string, { label: string; statuses?: string[] }> = {
  todos: { label: 'Todos' },
  'nao-pagos': { label: 'Não pagos', statuses: ['pending'] },
  enviar: { label: 'A enviar', statuses: ['paid', 'processing'] },
  enviados: { label: 'Enviados', statuses: ['shipped', 'delivered'] },
  cancelados: { label: 'Cancelados', statuses: ['cancelled', 'refunded'] },
};

const isDate = (s?: string) => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);

/** created_at within [de, ate] interpreted in Brazil time. */
export function dateRange(col: typeof o.createdAt, de?: string, ate?: string): SQL[] {
  const w: SQL[] = [];
  if (isDate(de)) w.push(sql`${col} >= (${de}::date)::timestamp at time zone 'America/Sao_Paulo'`);
  if (isDate(ate)) w.push(sql`${col} < ((${ate}::date + 1))::timestamp at time zone 'America/Sao_Paulo'`);
  return w;
}

export function orderWhere(f: OrderFilters): SQL | undefined {
  const w: SQL[] = [];
  const view = f.view ? ORDER_VIEWS[f.view] : undefined;
  if (view?.statuses) w.push(inArray(o.status, view.statuses as never[]));
  if (f.origem) {
    const src = f.origem.toLowerCase();
    if (src === 'direto') w.push(sql`coalesce(${o.utm}->>'source', '') = ''`);
    else w.push(sql`lower(${o.utm}->>'source') like ${src.replace(/[%_\\]/g, '') + '%'}`);
  }
  if (f.status && f.status in STATUS_SET) w.push(eq(o.status, f.status as never));
  if (f.pay && f.pay in PAY_SET) w.push(eq(o.paymentStatus, f.pay as never));
  if (f.method && ['pix', 'credit_card', 'boleto'].includes(f.method)) w.push(eq(o.paymentMethod, f.method as never));
  w.push(...dateRange(o.createdAt, f.de, f.ate));
  const q = f.q?.trim().replace(/^#/, '');
  if (q) {
    const like = `%${q.replace(/[%_\\]/g, m => '\\' + m)}%`;
    const parts: SQL[] = [ilike(o.name, like), ilike(o.email, like)];
    if (/^\d{1,9}$/.test(q)) parts.push(eq(o.number, Number(q)));
    if (q.length >= 4) parts.push(ilike(o.trackingCode, like));
    w.push(or(...parts)!);
  }
  return w.length ? and(...w) : undefined;
}
const STATUS_SET = { pending: 1, paid: 1, processing: 1, shipped: 1, delivered: 1, cancelled: 1, refunded: 1 };
const PAY_SET = { pending: 1, in_process: 1, approved: 1, rejected: 1, cancelled: 1, refunded: 1, expired: 1 };

export async function listOrders(f: OrderFilters) {
  const page = Math.max(1, Number(f.page) || 1);
  const where = orderWhere(f);
  const [rows, [total], statusCounts] = await Promise.all([
    db.select({
      id: o.id, number: o.number, name: o.name, email: o.email, status: o.status, paymentStatus: o.paymentStatus,
      paymentMethod: o.paymentMethod, totalCents: o.totalCents, createdAt: o.createdAt, utm: o.utm, trackingCode: o.trackingCode,
      items: sql<number>`(select coalesce(sum(quantity),0)::int from order_items where order_id = orders.id)`,
    }).from(o).where(where).orderBy(desc(o.createdAt)).limit(PAGE_SIZE).offset((page - 1) * PAGE_SIZE),
    db.select({ n: count() }).from(o).where(where),
    db.select({ status: o.status, n: count() }).from(o).groupBy(o.status),
  ]);
  return { rows, total: total?.n ?? 0, page, statusCounts: Object.fromEntries(statusCounts.map(s => [s.status, s.n])) as Record<string, number> };
}

export async function getOrder(id: number) {
  const [order] = await db.select().from(o).where(eq(o.id, id)).limit(1);
  if (!order) return null;
  const [items, events] = await Promise.all([
    db.select({
      id: schema.orderItems.id, title: schema.orderItems.title, variantTitle: schema.orderItems.variantTitle, sku: schema.orderItems.sku,
      imageUrl: schema.orderItems.imageUrl, priceCents: schema.orderItems.priceCents, quantity: schema.orderItems.quantity,
      productId: schema.orderItems.productId, offer: schema.orderItems.offer, productHandle: schema.products.handle,
    }).from(schema.orderItems).leftJoin(schema.products, eq(schema.products.id, schema.orderItems.productId))
      .where(eq(schema.orderItems.orderId, id)).orderBy(asc(schema.orderItems.id)),
    db.select().from(schema.orderEvents).where(eq(schema.orderEvents.orderId, id)).orderBy(desc(schema.orderEvents.createdAt), desc(schema.orderEvents.id)),
  ]);
  return { order, items, events };
}

export async function exportOrders(f: OrderFilters) {
  return db.select({
    number: o.number, createdAt: o.createdAt, status: o.status, paymentStatus: o.paymentStatus, paymentMethod: o.paymentMethod,
    name: o.name, email: o.email, phone: o.phone, subtotalCents: o.subtotalCents, discountCents: o.discountCents, shippingCents: o.shippingCents,
    totalCents: o.totalCents, couponCode: o.couponCode, shipping: o.shipping, trackingCode: o.trackingCode, address: o.shippingAddress, utm: o.utm,
    items: sql<string>`(select string_agg(quantity || 'x ' || title || coalesce(' (' || variant_title || ')', ''), ' | ') from order_items where order_id = orders.id)`,
  }).from(o).where(orderWhere(f)).orderBy(desc(o.createdAt)).limit(20000);
}

/** Previous (newer) and next (older) order, for j/k navigation on the detail page. */
export async function orderNeighbors(id: number, createdAt: Date) {
  const [newer] = await db.select({ id: o.id }).from(o).where(or(gt(o.createdAt, createdAt), and(eq(o.createdAt, createdAt), gt(o.id, id)))).orderBy(asc(o.createdAt), asc(o.id)).limit(1);
  const [older] = await db.select({ id: o.id }).from(o).where(or(lt(o.createdAt, createdAt), and(eq(o.createdAt, createdAt), lt(o.id, id)))).orderBy(desc(o.createdAt), desc(o.id)).limit(1);
  return { newer: newer?.id ?? null, older: older?.id ?? null };
}

/** What the customer did before buying (first-party analytics of the order's session). */
export async function orderJourney(sessionId: string | null) {
  if (!sessionId) return null;
  const [row] = await db.execute<{ first_at: string | null; last_at: string | null; pages: number; products: number; landing: string | null; device: string | null; referrer: string | null }>(sql`
    select min(created_at) as first_at, max(created_at) as last_at,
      count(*) filter (where type = 'page_view')::int as pages,
      count(distinct product_id) filter (where type = 'product_view')::int as products,
      (array_agg(path order by created_at) filter (where type = 'page_view'))[1] as landing,
      (array_agg(device order by created_at) filter (where device is not null))[1] as device,
      (array_agg(referrer order by created_at) filter (where referrer is not null))[1] as referrer
    from analytics_events where session_id = ${sessionId}`);
  if (!row?.first_at) return null;
  return { firstAt: new Date(row.first_at).toISOString(), lastAt: row.last_at ? new Date(row.last_at).toISOString() : null, pages: Number(row.pages), products: Number(row.products), landing: row.landing, device: row.device, referrer: row.referrer };
}

export async function customerOrderCount(email: string) {
  const [r] = await db.select({ n: count() }).from(o).where(and(sql`lower(${o.email}) = ${email.toLowerCase()}`, sql`${o.parentOrderId} is null`));
  return r?.n ?? 0;
}

/** Other orders that go in the same box: 1-click purchases made on the thank-you page of an order. */
export async function sameBox(order: { id: number; parentOrderId: number | null }) {
  const root = order.parentOrderId ?? order.id;
  const rows = await db.select({ id: o.id, number: o.number, paidAt: o.paidAt }).from(o)
    .where(and(or(eq(o.id, root), eq(o.parentOrderId, root)), sql`${o.id} <> ${order.id}`, sql`${o.status} not in ('cancelled','refunded')`)).orderBy(asc(o.id));
  return rows.map(r => ({ id: r.id, number: r.number, paid: !!r.paidAt }));
}
