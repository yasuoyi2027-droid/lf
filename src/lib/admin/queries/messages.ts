import 'server-only';
import { and, count, desc, eq, gte, ilike, or, sql, type SQL } from 'drizzle-orm';
import { db, schema } from '@/lib/db';

export const MESSAGES_PAGE = 30;
const esc = (s: string) => `%${s.replace(/[%_\\]/g, m => '\\' + m)}%`;
const m = schema.contactMessages;

export async function listMessages(sp: Record<string, string | undefined>) {
  const page = Math.max(1, Number(sp.page) || 1);
  const unreadOnly = sp.ver === 'nao-lidas';
  const w: SQL[] = [];
  if (unreadOnly) w.push(eq(m.isRead, false));
  const q = sp.q?.trim();
  if (q) w.push(or(ilike(m.name, esc(q)), ilike(m.email, esc(q)), ilike(m.message, esc(q)))!);
  const where = w.length ? and(...w) : undefined;
  const [rows, [total], [unread], [all]] = await Promise.all([
    db.select().from(m).where(where).orderBy(desc(m.createdAt)).limit(MESSAGES_PAGE).offset((page - 1) * MESSAGES_PAGE),
    db.select({ n: count() }).from(m).where(where),
    db.select({ n: count() }).from(m).where(eq(m.isRead, false)),
    db.select({ n: count() }).from(m),
  ]);
  return { page, unreadOnly, rows, total: total?.n ?? 0, unread: unread?.n ?? 0, all: all?.n ?? 0 };
}

export async function getMessage(id: number) {
  const [row] = await db.select().from(m).where(eq(m.id, id)).limit(1);
  return row ?? null;
}

/** Orders by the same e-mail, to show "already a customer" in the reading pane. */
export async function senderSummary(email: string) {
  const [r] = await db.select({
    orders: sql<number>`count(*) filter (where ${schema.orders.status} in ('paid','processing','shipped','delivered'))::int`,
    spent: sql<number>`coalesce(sum(${schema.orders.totalCents}) filter (where ${schema.orders.status} in ('paid','processing','shipped','delivered')),0)::int`,
    last: sql<{ id: number; number: number } | null>`(array_agg(json_build_object('id', ${schema.orders.id}, 'number', ${schema.orders.number}) order by ${schema.orders.createdAt} desc))[1]`,
  }).from(schema.orders).where(sql`lower(${schema.orders.email}) = ${email.trim().toLowerCase()}`);
  return r && (r.orders > 0 || r.last) ? r : null;
}

export async function newsletterStats(sp: Record<string, string | undefined>) {
  const n = schema.newsletterSubscribers;
  const page = Math.max(1, Number(sp.page) || 1);
  const q = sp.q?.trim();
  const where = q ? ilike(n.email, esc(q)) : undefined;
  const [rows, [total], [all], [last30]] = await Promise.all([
    db.select().from(n).where(where).orderBy(desc(n.createdAt)).limit(MESSAGES_PAGE).offset((page - 1) * MESSAGES_PAGE),
    db.select({ n: count() }).from(n).where(where),
    db.select({ n: count() }).from(n),
    db.select({ n: count() }).from(n).where(gte(n.createdAt, sql`now() - interval '30 days'`)),
  ]);
  return { page, rows, total: total?.n ?? 0, all: all?.n ?? 0, last30: last30?.n ?? 0 };
}
