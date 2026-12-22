import 'server-only';
import { desc, eq, sql } from 'drizzle-orm';
import { db, schema } from '@/lib/db';
import { decrypt, maskCpf } from '@/lib/crypto';

export const CUSTOMERS_PAGE = 25;
const PAID = sql.raw(`('paid','processing','shipped','delivered')`);

export type CustomerRow = {
  email: string; name: string | null; phone: string | null; orders: number; spent: number; last_order: string | null; since: string | null; marketing: boolean;
  city: string | null; state: string | null;
};

export const SEGMENTS: Record<string, { label: string; help: string; where: ReturnType<typeof sql> | null }> = {
  todos: { label: 'Todos', help: '', where: null },
  recorrentes: { label: 'Compraram mais de uma vez', help: 'Clientes fiéis: 2 compras pagas ou mais.', where: sql`orders >= 2` },
  newsletter: { label: 'Inscritos na newsletter', help: 'Aceitaram receber novidades por e-mail.', where: sql`marketing` },
  inativos: { label: 'Sem compras há 60 dias', help: 'Já compraram, mas não voltam há mais de 60 dias. Bom público para um cupom.', where: sql`orders > 0 and last_paid < now() - interval '60 days'` },
};

function base(q?: string, segment?: string) {
  const like = q?.trim() ? `%${q.trim().toLowerCase().replace(/[%_\\]/g, m => '\\' + m)}%` : null;
  return sql`
    with o as (
      select lower(email) as email,
        (array_agg(name order by created_at desc))[1] as name,
        (array_agg(phone order by created_at desc))[1] as phone,
        count(*) filter (where status in ${PAID} and parent_order_id is null)::int as orders,
        coalesce(sum(total_cents) filter (where status in ${PAID}), 0)::int as spent,
        max(created_at) as last_order, min(created_at) as first_order,
        max(created_at) filter (where status in ${PAID}) as last_paid,
        (array_agg(shipping_address->>'city' order by created_at desc))[1] as city,
        (array_agg(shipping_address->>'state' order by created_at desc))[1] as state
      from orders group by lower(email)
    ),
    c as (select lower(email) as email, name, phone, accepts_marketing, created_at from customers),
    j as (
      select coalesce(o.email, c.email) as email, coalesce(c.name, o.name) as name, coalesce(c.phone, o.phone) as phone,
        coalesce(o.orders, 0) as orders, coalesce(o.spent, 0) as spent, o.last_order, o.last_paid, o.city, o.state,
        least(c.created_at, o.first_order) as since,
        (coalesce(c.accepts_marketing, false) or exists (select 1 from newsletter_subscribers n where lower(n.email) = coalesce(o.email, c.email))) as marketing
      from o full outer join c on c.email = o.email
    )
    select * from j where true
      ${like ? sql`and (lower(coalesce(name,'')) like ${like} or email like ${like} or coalesce(phone,'') like ${like})` : sql``}
      ${segment && SEGMENTS[segment]?.where ? sql`and ${SEGMENTS[segment].where}` : sql``}`;
}

export async function listCustomers({ q, sort, page: pageRaw, segmento }: { q?: string; sort?: string; page?: string; segmento?: string }) {
  const page = Math.max(1, Number(pageRaw) || 1);
  const seg = segmento && segmento in SEGMENTS ? segmento : 'todos';
  const order = sort === 'gasto' ? sql`spent desc, last_order desc nulls last` : sort === 'pedidos' ? sql`orders desc, spent desc` : sort === 'nome' ? sql`lower(coalesce(name, email))` : sql`coalesce(last_order, since) desc nulls last`;
  const [rows, total, counts] = await Promise.all([
    db.execute<CustomerRow>(sql`${base(q, seg)} order by ${order} limit ${CUSTOMERS_PAGE} offset ${(page - 1) * CUSTOMERS_PAGE}`),
    db.execute<{ n: number }>(sql`select count(*)::int as n from (${base(q, seg)}) t`),
    db.execute<{ todos: number; recorrentes: number; newsletter: number; inativos: number }>(sql`
      select count(*)::int as todos, count(*) filter (where orders >= 2)::int as recorrentes, count(*) filter (where marketing)::int as newsletter,
        count(*) filter (where orders > 0 and last_paid < now() - interval '60 days')::int as inativos from (${base()}) t`),
  ]);
  const c = counts[0];
  return { rows: [...rows], total: Number(total[0]?.n ?? 0), page, segment: seg, counts: { todos: Number(c?.todos ?? 0), recorrentes: Number(c?.recorrentes ?? 0), newsletter: Number(c?.newsletter ?? 0), inativos: Number(c?.inativos ?? 0) } as Record<string, number> };
}

export async function exportCustomers(segment?: string) {
  return [...(await db.execute<CustomerRow>(sql`${base(undefined, segment)} order by spent desc`))];
}

export type CustomerEvent = { at: string; kind: 'signup' | 'order' | 'paid' | 'shipped' | 'delivered' | 'cancelled' | 'review' | 'newsletter' | 'message'; text: string; href?: string };

/** Everything this customer did, newest first. */
export async function customerTimeline(email: string): Promise<CustomerEvent[]> {
  const [orders, reviews, news, msgs, cust] = await Promise.all([
    db.execute<{ id: number; number: number; total_cents: number; created_at: string; paid_at: string | null; shipped_at: string | null; delivered_at: string | null; cancelled_at: string | null }>(sql`
      select id, number, total_cents, created_at, paid_at, shipped_at, delivered_at, cancelled_at from orders where lower(email) = ${email} order by created_at desc limit 50`),
    db.execute<{ id: number; rating: number; title: string; created_at: string }>(sql`
      select r.id, r.rating, p.title, r.created_at from reviews r join products p on p.id = r.product_id where lower(r.email) = ${email} order by r.created_at desc limit 20`),
    db.execute<{ created_at: string; source: string | null }>(sql`select created_at, source from newsletter_subscribers where lower(email) = ${email} limit 1`),
    db.execute<{ id: number; message: string; created_at: string }>(sql`select id, message, created_at from contact_messages where lower(email) = ${email} order by created_at desc limit 10`),
    db.execute<{ created_at: string }>(sql`select created_at from customers where lower(email) = ${email} limit 1`),
  ]);
  const iso = (d: string | Date) => new Date(d).toISOString();
  const brl = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const ev: CustomerEvent[] = [];
  for (const o of orders) {
    const href = `/admin/pedidos/${o.id}/`;
    ev.push({ at: iso(o.created_at), kind: 'order', text: `Fez o pedido #${o.number} de ${brl(Number(o.total_cents))}`, href });
    if (o.paid_at) ev.push({ at: iso(o.paid_at), kind: 'paid', text: `Pagou o pedido #${o.number}`, href });
    if (o.shipped_at) ev.push({ at: iso(o.shipped_at), kind: 'shipped', text: `Pedido #${o.number} foi enviado`, href });
    if (o.delivered_at) ev.push({ at: iso(o.delivered_at), kind: 'delivered', text: `Recebeu o pedido #${o.number}`, href });
    if (o.cancelled_at) ev.push({ at: iso(o.cancelled_at), kind: 'cancelled', text: `Pedido #${o.number} foi cancelado`, href });
  }
  for (const r of reviews) ev.push({ at: iso(r.created_at), kind: 'review', text: `Avaliou ${r.title} com ${r.rating} ${Number(r.rating) === 1 ? 'estrela' : 'estrelas'}`, href: `/admin/avaliacoes/?id=${r.id}` });
  for (const n of news) ev.push({ at: iso(n.created_at), kind: 'newsletter', text: 'Se inscreveu na newsletter' });
  for (const m of msgs) ev.push({ at: iso(m.created_at), kind: 'message', text: `Mandou uma mensagem: "${m.message.slice(0, 80)}${m.message.length > 80 ? '…' : ''}"`, href: `/admin/mensagens/?id=${m.id}` });
  for (const c of cust) ev.push({ at: iso(c.created_at), kind: 'signup', text: 'Primeiro cadastro na loja' });
  return ev.sort((a, b) => b.at.localeCompare(a.at));
}

export async function getCustomer(emailRaw: string) {
  const email = emailRaw.trim().toLowerCase();
  const [customer] = await db.select().from(schema.customers).where(sql`lower(${schema.customers.email}) = ${email}`).limit(1);
  const orders = await db.select({
    id: schema.orders.id, number: schema.orders.number, status: schema.orders.status, paymentStatus: schema.orders.paymentStatus,
    totalCents: schema.orders.totalCents, createdAt: schema.orders.createdAt, name: schema.orders.name, phone: schema.orders.phone,
    cpf: schema.orders.cpfEncrypted, address: schema.orders.shippingAddress, utm: schema.orders.utm,
  }).from(schema.orders).where(sql`lower(${schema.orders.email}) = ${email}`).orderBy(desc(schema.orders.createdAt));
  if (!customer && orders.length === 0) return null;
  const paid = orders.filter(o => ['paid', 'processing', 'shipped', 'delivered'].includes(o.status));
  const cpfEnc = customer?.cpfEncrypted ?? orders.find(o => o.cpf)?.cpf ?? null;
  let cpfMasked: string | null = null;
  if (cpfEnc) { try { cpfMasked = maskCpf(decrypt(cpfEnc)); } catch { cpfMasked = '***'; } }
  const [reviews] = await db.select({ n: sql<number>`count(*)::int` }).from(schema.reviews).where(eq(sql`lower(${schema.reviews.email})`, email));
  return {
    email,
    name: customer?.name ?? orders[0]?.name ?? null,
    phone: customer?.phone ?? orders[0]?.phone ?? null,
    acceptsMarketing: (customer?.acceptsMarketing ?? false) || (await db.execute(sql`select 1 from newsletter_subscribers where lower(email) = ${email} limit 1`)).length > 0,
    lastOrderAt: orders[0]?.createdAt ?? null,
    since: customer?.createdAt ?? orders[orders.length - 1]?.createdAt ?? null,
    cpfMasked,
    address: orders[0]?.address ?? null,
    firstUtm: orders[orders.length - 1]?.utm ?? {},
    orders: orders.map(({ cpf: _c, address: _a, utm: _u, ...o }) => o),
    stats: { orders: paid.length, spent: paid.reduce((s, o) => s + o.totalCents, 0), avg: paid.length ? Math.round(paid.reduce((s, o) => s + o.totalCents, 0) / paid.length) : 0 },
    reviews: reviews?.n ?? 0,
  };
}
