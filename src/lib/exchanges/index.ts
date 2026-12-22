import 'server-only';
// Exchanges and returns asked on the store (/trocar/<order token>/) and answered in /admin/trocas/.
// Stock: the wanted size is reserved on approval and given back if it is refused/cancelled; the returned piece goes back on receipt.
import { after } from 'next/server';
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { db, schema } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { variantLabel } from '@/lib/colors';
import { InsufficientStockError, releaseStock, reserveStock, type Tx } from '@/lib/checkout/stock';
import { absoluteUrl, siteUrl } from '@/lib/checkout/site';
import { addOrderEvent } from '@/lib/orders';
import { adminEmail, getBrand, sendEmailResult } from '@/lib/email';
import { exchangeAdminEmail, exchangeEmail } from '@/lib/email/templates';
import { queueBackInStock } from '@/lib/stock-alerts';
import { KIND_LABEL, type ExchangeKind, type ExchangeSettings, type ExchangeStatus } from './types';

const { exchanges, orders, orderItems, productVariants } = schema;
type Order = typeof orders.$inferSelect;
export type Exchange = typeof exchanges.$inferSelect;
export class ExchangeError extends Error {}
const DAY = 86_400_000;
const OPEN: ExchangeStatus[] = ['requested', 'approved', 'received'];

/** What this order can still ask. Before the delivery is registered every option is open: the store decides. */
export function exchangeRights(o: Pick<Order, 'status' | 'deliveredAt'>, s: ExchangeSettings): { kinds: ExchangeKind[]; reason: string | null } {
  if (!s.enabled) return { kinds: [], reason: 'As trocas pelo site estão desligadas. Fale com a gente pelo Atendimento.' };
  if (o.status === 'cancelled' || o.status === 'refunded') return { kinds: [], reason: 'Este pedido foi cancelado.' };
  if (o.status !== 'shipped' && o.status !== 'delivered') return { kinds: [], reason: 'Este pedido ainda não foi enviado. Para mudar ou cancelar, fale com a gente pelo Atendimento.' };
  if (!o.deliveredAt) return { kinds: ['exchange', 'return', 'defect'], reason: null };
  const days = Math.floor((Date.now() - o.deliveredAt.getTime()) / DAY);
  const kinds: ExchangeKind[] = [];
  if (days <= Math.max(7, s.days)) kinds.push('exchange', 'return');
  if (days <= Math.max(90, s.defectDays)) kinds.push('defect');
  return { kinds, reason: kinds.length ? null : 'O prazo de troca deste pedido já passou. Fale com a gente pelo Atendimento.' };
}

const validToken = (t: string) => /^[A-Za-z0-9_-]{20,100}$/.test(t);

export type ExchangeItemView = { id: number; title: string; variantTitle: string | null; imageUrl: string | null; left: number; swaps: { variantId: number; label: string }[] };
export type ExchangeView = { id: number; kind: ExchangeKind; status: ExchangeStatus; createdAt: string; reply: string | null; postingCode: string | null; items: string[] };
const lineText = (i: schema.ExchangeItem) => `${i.quantity}x ${i.title}${i.variantTitle ? ` (${i.variantTitle})` : ''}${i.wantTitle ? ` → ${i.wantTitle}` : ''}`;

/** Units of each order line already in a request that was not refused or cancelled. */
async function taken(tx: Tx | typeof db, orderId: number) {
  const rows = await tx.select({ items: exchanges.items }).from(exchanges).where(and(eq(exchanges.orderId, orderId), inArray(exchanges.status, [...OPEN, 'done'])));
  const m = new Map<number, number>();
  for (const i of rows.flatMap(r => r.items)) m.set(i.orderItemId, (m.get(i.orderItemId) ?? 0) + i.quantity);
  return m;
}

export async function exchangePage(token: string) {
  if (!validToken(token)) return null;
  const [o] = await db.select().from(orders).where(eq(orders.publicToken, token)).limit(1);
  if (!o) return null;
  const [s, items, used, list] = await Promise.all([
    getSettings(), db.select().from(orderItems).where(eq(orderItems.orderId, o.id)).orderBy(asc(orderItems.id)), taken(db, o.id),
    db.select().from(exchanges).where(eq(exchanges.orderId, o.id)).orderBy(desc(exchanges.id)),
  ]);
  const pids = [...new Set(items.flatMap(i => (i.productId ? [i.productId] : [])))];
  const vars = pids.length ? await db.select().from(productVariants).where(inArray(productVariants.productId, pids)).orderBy(asc(productVariants.position)) : [];
  return {
    order: { number: o.number, name: o.name, token }, rights: exchangeRights(o, s.exchanges), rules: s.exchanges.rules,
    items: items.map((i): ExchangeItemView => ({
      id: i.id, title: i.title, variantTitle: i.variantTitle, imageUrl: i.imageUrl, left: Math.max(0, i.quantity - (used.get(i.id) ?? 0)),
      swaps: vars.filter(v => v.productId === i.productId && v.id !== i.variantId && (!v.trackStock || v.stock > 0)).map(v => ({ variantId: v.id, label: variantLabel(v.optionValues) })),
    })),
    requests: list.map((x): ExchangeView => ({ id: x.id, kind: x.kind, status: x.status, createdAt: x.createdAt.toISOString(), reply: x.reply, postingCode: x.postingCode, items: x.items.map(lineText) })),
  };
}

export type NewExchange = { kind: ExchangeKind; items: { orderItemId: number; quantity: number; wantVariantId: number | null }[]; message: string };

export async function createExchange(token: string, d: NewExchange): Promise<number> {
  if (!validToken(token)) throw new ExchangeError('Pedido não encontrado.');
  const s = (await getSettings()).exchanges;
  const { x, o } = await db.transaction(async tx => {
    // locks the order: two taps on the button cannot ask for the same piece twice
    const [o] = await tx.select().from(orders).where(eq(orders.publicToken, token)).for('update').limit(1);
    if (!o) throw new ExchangeError('Pedido não encontrado.');
    const rights = exchangeRights(o, s);
    if (!rights.kinds.includes(d.kind)) throw new ExchangeError(rights.reason ?? 'O prazo para esse tipo de pedido já passou.');
    const [lines, used] = [await tx.select().from(orderItems).where(eq(orderItems.orderId, o.id)), await taken(tx, o.id)];
    const items: schema.ExchangeItem[] = [];
    for (const w of d.items) {
      const l = lines.find(i => i.id === w.orderItemId);
      if (!l || items.some(i => i.orderItemId === w.orderItemId)) throw new ExchangeError('Escolha as peças de novo.');
      if (w.quantity > l.quantity - (used.get(l.id) ?? 0)) throw new ExchangeError(`Já existe um pedido para “${l.title}”.`);
      const item: schema.ExchangeItem = { orderItemId: l.id, title: l.title, variantTitle: l.variantTitle, imageUrl: l.imageUrl, quantity: w.quantity, priceCents: l.priceCents, variantId: l.variantId };
      if (d.kind === 'exchange') {
        const [v] = w.wantVariantId && l.productId ? await tx.select().from(productVariants).where(and(eq(productVariants.id, w.wantVariantId), eq(productVariants.productId, l.productId))) : [];
        if (!v || v.id === l.variantId) throw new ExchangeError(`Escolha o que você quer no lugar de “${l.title}”.`);
        if (v.trackStock && v.stock < w.quantity) throw new ExchangeError('Essa opção acabou de esgotar. Escolha outra.');
        item.wantVariantId = v.id; item.wantTitle = variantLabel(v.optionValues);
      }
      items.push(item);
    }
    if (!items.length) throw new ExchangeError('Escolha pelo menos uma peça.');
    const [x] = await tx.insert(exchanges).values({ orderId: o.id, kind: d.kind, items, message: d.message || null }).returning();
    return { x, o };
  });
  await addOrderEvent(o.id, 'exchange', `${KIND_LABEL[x.kind]} pedida pela cliente: ${x.items.map(lineText).join(', ')}`, 'customer');
  after(async () => { await mailCustomer(x, o); await mailStore(x, o); });
  return x.id;
}

export async function cancelByCustomer(token: string, id: number): Promise<boolean> {
  if (!validToken(token)) return false;
  const [r] = await db.update(exchanges).set({ status: 'cancelled', updatedAt: new Date() })
    .where(and(eq(exchanges.id, id), eq(exchanges.status, 'requested'), sql`${exchanges.orderId} = (select id from orders where public_token = ${token})`)).returning();
  if (r) await addOrderEvent(r.orderId, 'exchange', `${KIND_LABEL[r.kind]} cancelada pela cliente`, 'customer');
  return !!r;
}

/* ---------------- admin ---------------- */

export type ExchangeStep =
  | { to: 'approved'; postingCode: string; reply: string }
  | { to: 'refused'; reply: string }
  | { to: 'received'; restock: boolean }
  | { to: 'done'; reply: string };
const FROM: Record<ExchangeStep['to'], ExchangeStatus[]> = { approved: ['requested'], refused: ['requested', 'approved', 'received'], received: ['approved'], done: ['received', 'approved'] };

export async function advanceExchange(id: number, step: ExchangeStep, actor: string): Promise<void> {
  const swaps = (x: Exchange) => x.items.flatMap(i => (i.wantVariantId ? [{ variantId: i.wantVariantId, quantity: i.quantity, title: `${i.title} (${i.wantTitle})` }] : []));
  let back = false;
  const { x, o } = await db.transaction(async tx => {
    const [cur] = await tx.select().from(exchanges).where(eq(exchanges.id, id)).for('update');
    if (!cur) throw new ExchangeError('Pedido de troca não encontrado.');
    if (!FROM[step.to].includes(cur.status)) throw new ExchangeError('Este pedido já mudou de etapa. Atualize a página.');
    const set: Partial<typeof exchanges.$inferInsert> = { status: step.to, handledBy: actor, updatedAt: new Date() };
    if (step.to === 'approved') {
      set.postingCode = step.postingCode || null; set.reply = step.reply || null;
      if (swaps(cur).length) {
        try { await reserveStock(tx, swaps(cur)); } catch (e) { if (e instanceof InsufficientStockError) throw new ExchangeError(`Não tem mais estoque de ${e.title}. Combine outra opção com a cliente.`); throw e; }
        set.reserved = true;
      }
    }
    if (step.to === 'refused') {
      if (!step.reply) throw new ExchangeError('Explique para a cliente por que não foi aprovada.');
      set.reply = step.reply;
      if (cur.reserved) { await releaseStock(tx, swaps(cur)); set.reserved = false; back = true; }
    }
    if (step.to === 'received' && step.restock) { await releaseStock(tx, cur.items.map(i => ({ variantId: i.variantId, quantity: i.quantity }))); back = true; }
    if (step.to === 'done') { set.reply = step.reply || cur.reply; set.reserved = false; } // the reserved piece left with the customer
    const [x] = await tx.update(exchanges).set(set).where(eq(exchanges.id, id)).returning();
    const [o] = await tx.select().from(orders).where(eq(orders.id, x.orderId));
    return { x, o };
  });
  const label = { approved: 'aprovada', refused: 'recusada', received: 'peça recebida', done: 'finalizada' }[step.to];
  await addOrderEvent(o.id, 'exchange', `${KIND_LABEL[x.kind]}: ${label}${x.postingCode && step.to === 'approved' ? ` (código de postagem ${x.postingCode})` : ''}`, actor);
  if (back) queueBackInStock();
  after(() => mailCustomer(x, o));
}

export const EXCHANGE_TABS = { requested: 'Para responder', approved: 'Esperando a peça', received: 'Para finalizar', closed: 'Encerradas' } as const;
export type ExchangeTab = keyof typeof EXCHANGE_TABS;
export async function listExchanges(tab: ExchangeTab) {
  const closed: ExchangeStatus[] = ['done', 'refused', 'cancelled'];
  const [rows, counts] = await Promise.all([
    db.select({ x: exchanges, number: orders.number, name: orders.name, email: orders.email, phone: orders.phone, deliveredAt: orders.deliveredAt, token: orders.publicToken })
      .from(exchanges).innerJoin(orders, eq(orders.id, exchanges.orderId)).where(tab === 'closed' ? inArray(exchanges.status, closed) : eq(exchanges.status, tab))
      .orderBy(tab === 'closed' ? desc(exchanges.updatedAt) : asc(exchanges.createdAt)).limit(100),
    db.select({ status: exchanges.status, n: sql<number>`count(*)::int` }).from(exchanges).groupBy(exchanges.status),
  ]);
  const n = (s: ExchangeStatus) => Number(counts.find(c => c.status === s)?.n ?? 0);
  return { rows, counts: { requested: n('requested'), approved: n('approved'), received: n('received'), closed: closed.reduce((t, s) => t + n(s), 0) } satisfies Record<ExchangeTab, number> };
}
export type ExchangeRow = Awaited<ReturnType<typeof listExchanges>>['rows'][number];

/* ---------------- e-mails (never break the request) ---------------- */

async function mailCustomer(x: Exchange, o: Order) {
  try {
    const t = exchangeEmail(await getBrand(), { status: x.status, kindLabel: KIND_LABEL[x.kind], name: o.name, number: o.number, items: x.items.map(lineText), reply: x.reply, postingCode: x.status === 'approved' ? x.postingCode : null }, absoluteUrl(`/trocar/${o.publicToken}/`));
    await sendEmailResult({ to: o.email, subject: t.subject, html: t.html, text: t.text });
  } catch (e) { console.error('[trocas] e-mail para a cliente', e instanceof Error ? e.message : e); }
}
async function mailStore(x: Exchange, o: Order) {
  try {
    const to = await adminEmail();
    if (!to) return;
    const host = process.env.ADMIN_HOST;
    const t = exchangeAdminEmail(await getBrand(), { kindLabel: KIND_LABEL[x.kind], name: o.name, number: o.number, items: x.items.map(lineText), message: x.message }, `${host ? `https://${host.replace(/^https?:\/\//, '')}` : siteUrl()}/admin/trocas/`);
    await sendEmailResult({ to, subject: t.subject, html: t.html, text: t.text });
  } catch (e) { console.error('[trocas] aviso para a loja', e instanceof Error ? e.message : e); }
}
