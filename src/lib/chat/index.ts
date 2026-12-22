import 'server-only';
// Live chat: the customer writes on the store, a person answers in /admin/atendimento/. No websockets (Vercel functions):
// both sides ask for news every few seconds while the screen is open. The customer is recognized by a random cookie
// (lf_chat, only its hash is stored), so nobody can read a conversation knowing just a name or an e-mail.
import { cookies } from 'next/headers';
import { and, asc, desc, eq, gt, ilike, lt, or, sql } from 'drizzle-orm';
import { db, schema } from '@/lib/db';
import { getCards } from '@/lib/catalog';
import { randomToken, sha256 } from '@/lib/crypto';
import { getSettings } from '@/lib/settings';
import { SID_COOKIE } from '@/lib/analytics';
import { currentCustomer } from '@/lib/customer-auth';
import { adminEmail, getBrand, sendEmailResult } from '@/lib/email';
import { chatAdminEmail, chatReplyEmail } from '@/lib/email/templates';
import { absoluteUrl, siteUrl } from '@/lib/checkout/site';
import { parseContact } from '@/lib/stock-alerts';
import type { ChatMsg, ChatProduct, ChatState, InboxChat, InboxThread } from './types';

const { chats, chatMessages, adminUsers } = schema;
export const CHAT_COOKIE = 'lf_chat';
const AGENT_ALIVE_S = 150; // a background tab is only allowed to call once a minute
const HERE_S = 40;
const TYPING_S = 7;
const PAGE = 60;
type Chat = typeof chats.$inferSelect;
const first = (name: string) => name.trim().split(/\s+/)[0] || name;
const recent = (d: Date | null, s: number) => !!d && Date.now() - d.getTime() < s * 1000;

/** Someone with "Estou atendendo" on and the admin open. */
export async function agentOnline(): Promise<{ online: boolean; name: string | null }> {
  const [u] = await db.select({ name: adminUsers.name }).from(adminUsers)
    .where(and(eq(adminUsers.chatAvailable, true), gt(adminUsers.chatSeenAt, sql`now() - make_interval(secs => ${AGENT_ALIVE_S})`)))
    .orderBy(desc(adminUsers.chatSeenAt)).limit(1);
  return { online: !!u, name: u ? first(u.name) : null };
}

async function products(ids: (number | null)[]): Promise<Map<number, ChatProduct>> {
  const list = [...new Set(ids.filter((x): x is number => x != null))];
  if (!list.length) return new Map();
  return new Map((await getCards(list)).map(c => [c.id, { id: c.id, handle: c.handle, title: c.title, imageUrl: c.images[0]?.url ?? null, priceCents: c.priceCents, available: c.available }]));
}

async function toMsgs(rows: (typeof chatMessages.$inferSelect)[]): Promise<ChatMsg[]> {
  const p = await products(rows.map(r => r.productId));
  return rows.map(r => ({ id: r.id, sender: r.sender, author: r.authorName, body: r.body, product: r.productId ? p.get(r.productId) ?? null : null, at: r.createdAt.toISOString() }));
}

/* ---------------- customer side ---------------- */

async function mine(): Promise<Chat | null> {
  const t = (await cookies()).get(CHAT_COOKIE)?.value;
  if (!t || t.length > 100) return null;
  const [c] = await db.select().from(chats).where(eq(chats.tokenHash, sha256(t))).limit(1);
  return c ?? null;
}

const cleanPage = (p: string | undefined) => (p && /^\/[^\s?#]{0,300}$/.test(p) && !/^\/(pedido|avaliar|carrinho|trocar|admin)\//.test(p) ? p : null);

/** `open`: the chat is on the screen (marks as read). */
export async function customerState(opts: { after: number; open: boolean; page?: string }): Promise<ChatState> {
  const [agent, c] = await Promise.all([agentOnline(), mine()]);
  if (!c) {
    const me = opts.open ? await currentCustomer() : null;
    return { online: agent.online, agent: agent.name, chat: null, messages: [], me: me ? { name: me.name ?? '', contact: me.email } : null };
  }
  const rows = opts.open ? await db.select().from(chatMessages).where(and(eq(chatMessages.chatId, c.id), gt(chatMessages.id, opts.after))).orderBy(desc(chatMessages.id)).limit(200) : [];
  if (opts.open) {
    const page = cleanPage(opts.page);
    await db.update(chats).set({ customerSeenAt: new Date(), unreadCustomer: 0, ...(page ? { page } : {}) }).where(eq(chats.id, c.id));
  }
  return {
    online: agent.online, agent: agent.name,
    chat: { name: c.name, hasContact: !!(c.email || c.phone), closed: c.status === 'closed', typing: recent(c.storeTypingAt, TYPING_S), unread: opts.open ? 0 : c.unreadCustomer },
    messages: await toMsgs(rows.reverse()),
  };
}

export async function startChat(input: { name: string; contact: string; message: string; page?: string }): Promise<{ ok: true } | { ok: false; error: string }> {
  const contact = input.contact.trim() ? parseContact(input.contact) : null;
  if (input.contact.trim() && !contact) return { ok: false, error: 'Digite um WhatsApp com DDD ou um e-mail válido.' };
  if (!contact && !(await agentOnline()).online) return { ok: false, error: 'Deixe seu WhatsApp ou e-mail para a gente conseguir te responder.' };
  const jar = await cookies();
  const token = randomToken(24);
  const me = await currentCustomer();
  const [c] = await db.insert(chats).values({
    tokenHash: sha256(token), name: input.name, email: contact?.channel === 'email' ? contact.contact : me?.email ?? null, phone: contact?.channel === 'whatsapp' ? contact.contact : null,
    customerId: me?.id ?? null, sessionId: jar.get(SID_COOKIE)?.value ?? null, page: cleanPage(input.page), customerSeenAt: new Date(), unreadStore: 1,
  }).returning();
  await db.insert(chatMessages).values({ chatId: c.id, sender: 'customer', body: input.message });
  jar.set(CHAT_COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' && !!process.env.VERCEL, path: '/', maxAge: 60 * 60 * 24 * 90 });
  await warnStore(c, input.message);
  return { ok: true };
}

export async function customerSend(body: string): Promise<boolean> {
  const c = await mine();
  if (!c) return false;
  const me = c.customerId ? null : await currentCustomer(); // logged in after the chat started
  await db.transaction(async tx => {
    await tx.insert(chatMessages).values({ chatId: c.id, sender: 'customer', body });
    await tx.update(chats).set({ status: 'open', unreadStore: sql`${chats.unreadStore} + 1`, lastMessageAt: new Date(), customerSeenAt: new Date(), customerTypingAt: null, ...(me ? { customerId: me.id, email: c.email ?? me.email } : {}) })
      .where(eq(chats.id, c.id));
  });
  if (c.unreadStore === 0) await warnStore(c, body);
  return true;
}

export async function customerTyping(): Promise<void> {
  const c = await mine();
  if (c) await db.update(chats).set({ customerTypingAt: new Date() }).where(eq(chats.id, c.id));
}

/** Nobody online: e-mail the store, so the message is not lost. */
async function warnStore(c: Chat, body: string) {
  try {
    if ((await agentOnline()).online) return;
    const to = await adminEmail();
    if (!to) return;
    const host = process.env.ADMIN_HOST;
    const t = chatAdminEmail(await getBrand(), { name: c.name, contact: c.email ?? c.phone, message: body }, `${host ? `https://${host.replace(/^https?:\/\//, '')}` : siteUrl()}/admin/atendimento/?c=${c.id}`);
    await sendEmailResult({ to, subject: t.subject, html: t.html, text: t.text });
  } catch (e) { console.error('[chat] aviso para a loja', e instanceof Error ? e.message : e); }
}

/* ---------------- admin side ---------------- */

export async function touchAgent(userId: string): Promise<{ available: boolean }> {
  const [u] = await db.update(adminUsers).set({ chatSeenAt: new Date() }).where(eq(adminUsers.id, userId)).returning({ a: adminUsers.chatAvailable });
  return { available: !!u?.a };
}
export const setAvailable = (userId: string, on: boolean) => db.update(adminUsers).set({ chatAvailable: on, chatSeenAt: new Date() }).where(eq(adminUsers.id, userId));

/** Conversations waiting for an answer, for the menu badge and the sound. */
export async function chatPulse(): Promise<{ waiting: number; newest: number }> {
  const [r] = await db.execute<{ n: number; m: number }>(sql`
    select (select count(*) from chats where status = 'open' and unread_store > 0)::int n, (select coalesce(max(id), 0) from chat_messages where sender = 'customer')::int m`);
  return { waiting: Number(r?.n ?? 0), newest: Number(r?.m ?? 0) };
}

const esc = (q: string) => `%${q.replace(/[\\%_]/g, m => '\\' + m)}%`;

export async function inbox(status: 'open' | 'closed', q: string): Promise<InboxChat[]> {
  const rows = await db.select({
    c: chats, agent: adminUsers.name,
    last: sql<{ body: string; sender: ChatMsg['sender']; product: boolean } | null>`(select json_build_object('body', left(m.body, 140), 'sender', m.sender, 'product', m.product_id is not null) from chat_messages m where m.chat_id = ${chats.id} and m.sender <> 'system' order by m.id desc limit 1)`,
  }).from(chats).leftJoin(adminUsers, eq(adminUsers.id, chats.assignedTo))
    .where(and(eq(chats.status, status), q ? or(ilike(chats.name, esc(q)), ilike(chats.email, esc(q)), ilike(chats.phone, esc(q))) : undefined))
    .orderBy(desc(chats.lastMessageAt)).limit(100);
  return rows.map(({ c, agent, last }) => ({
    id: c.id, name: c.name, contact: c.phone ?? c.email, status: c.status, unread: c.unreadStore, last: last?.body || (last?.product ? 'Enviou uma peça' : ''), lastSender: last?.sender ?? null,
    lastAt: c.lastMessageAt.toISOString(), here: recent(c.customerSeenAt, HERE_S), assignedTo: c.assignedTo, assignedName: agent ? first(agent) : null,
  }));
}

export async function thread(id: number, after: number): Promise<InboxThread | null> {
  const [c] = await db.select().from(chats).where(eq(chats.id, id)).limit(1);
  if (!c) return null;
  const rows = await db.select().from(chatMessages).where(and(eq(chatMessages.chatId, id), gt(chatMessages.id, after))).orderBy(desc(chatMessages.id)).limit(PAGE + 1);
  if (c.unreadStore) await db.update(chats).set({ unreadStore: 0 }).where(eq(chats.id, id));
  const orders = c.customerId || c.email ? await db.select({
    id: schema.orders.id, number: schema.orders.number, status: schema.orders.status, totalCents: schema.orders.totalCents, at: schema.orders.createdAt, tracking: schema.orders.trackingCode, customerId: schema.orders.customerId,
  }).from(schema.orders).where(c.customerId ? eq(schema.orders.customerId, c.customerId) : eq(sql`lower(${schema.orders.email})`, c.email!)).orderBy(desc(schema.orders.createdAt)).limit(5) : [];
  return {
    id: c.id, name: c.name, email: c.email, phone: c.phone, page: c.page, status: c.status, here: recent(c.customerSeenAt, HERE_S), typing: recent(c.customerTypingAt, TYPING_S),
    seenAt: c.customerSeenAt?.toISOString() ?? null, startedAt: c.createdAt.toISOString(), assignedTo: c.assignedTo,
    messages: await toMsgs(rows.slice(0, PAGE).reverse()), more: after === 0 && rows.length > PAGE,
    orders: { verified: !!c.customerId, list: orders.map(({ customerId: _c, ...o }) => ({ ...o, at: o.at.toISOString() })) },
  };
}

export async function olderMessages(id: number, before: number): Promise<{ messages: ChatMsg[]; more: boolean }> {
  const rows = await db.select().from(chatMessages).where(and(eq(chatMessages.chatId, id), lt(chatMessages.id, before))).orderBy(desc(chatMessages.id)).limit(PAGE + 1);
  return { messages: await toMsgs(rows.slice(0, PAGE).reverse()), more: rows.length > PAGE };
}

export async function storeSend(user: { id: string; name: string }, id: number, body: string, productId: number | null): Promise<boolean> {
  const [c] = await db.select().from(chats).where(eq(chats.id, id)).limit(1);
  if (!c) return false;
  await db.transaction(async tx => {
    await tx.insert(chatMessages).values({ chatId: id, sender: 'store', authorName: first(user.name), body, productId });
    await tx.update(chats).set({ status: 'open', unreadStore: 0, unreadCustomer: sql`${chats.unreadCustomer} + 1`, lastMessageAt: new Date(), storeTypingAt: null, assignedTo: c.assignedTo ?? user.id }).where(eq(chats.id, id));
  });
  // she left the store: the answer goes by e-mail (one per absence, not one per message)
  const away = !recent(c.customerSeenAt, 90);
  if (away && c.email && (!c.emailedAt || (c.customerSeenAt && c.emailedAt < c.customerSeenAt))) {
    const p = productId ? (await products([productId])).get(productId) : null;
    const t = chatReplyEmail(await getBrand(), { name: c.name, agent: first(user.name), message: body || p?.title || '' }, absoluteUrl(p ? `/produtos/${p.handle}/` : '/?atendimento=1'), p ? 'Ver a peça' : 'Continuar a conversa');
    const r = await sendEmailResult({ to: c.email, subject: t.subject, html: t.html, text: t.text });
    if (r.ok) await db.update(chats).set({ emailedAt: new Date() }).where(eq(chats.id, id));
  }
  return true;
}

export const storeTyping = (id: number) => db.update(chats).set({ storeTypingAt: new Date() }).where(eq(chats.id, id));

export async function setChatStatus(user: { name: string }, id: number, status: 'open' | 'closed') {
  const r = await db.update(chats).set({ status, unreadStore: 0 }).where(and(eq(chats.id, id), eq(chats.status, status === 'open' ? 'closed' : 'open'))).returning({ id: chats.id });
  if (r.length) await db.insert(chatMessages).values({ chatId: id, sender: 'system', authorName: first(user.name), body: status === 'closed' ? 'Conversa encerrada. Se precisar, é só escrever de novo.' : 'Conversa reaberta.' });
}
export const deleteChat = (id: number) => db.delete(chats).where(eq(chats.id, id));

/** People who can answer (for "passar para"). */
export const agents = () => db.select({ id: adminUsers.id, name: adminUsers.name }).from(adminUsers).orderBy(asc(adminUsers.name));
export const assignChat = (id: number, to: string | null) => db.update(chats).set({ assignedTo: to }).where(eq(chats.id, id));

export const chatSettings = async () => (await getSettings()).chat;
