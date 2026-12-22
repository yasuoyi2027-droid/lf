import 'server-only';
// Abandoned carts: saved when the customer finishes the contact step of the checkout (never while typing), used by
// /admin/carrinhos/ (WhatsApp in one click) and by one automatic e-mail for who accepted marketing.
import { and, eq, or, sql } from 'drizzle-orm';
import { db, schema } from '@/lib/db';
import type { SavedCartItem } from '@/lib/db/schema';
import { randomToken } from '@/lib/crypto';
import { readAttribution } from '@/lib/analytics';
import { priceCart } from '@/lib/checkout/pricing';
import { siteUrl } from '@/lib/checkout/site';
import { getBrand, sendEmailResult } from '@/lib/email';
import { cartReminderEmail } from '@/lib/email/templates';
import { loadIntegration } from '@/lib/integrations/config';

const c = schema.abandonedCarts;
/** Minutes without finishing before a cart counts as abandoned. */
export const ABANDON_MINUTES = 30;
export const cartUrl = (token: string) => siteUrl(`/carrinho/${token}/`);

export type CartContact = { email: string; name: string; phone: string; acceptsMarketing: boolean };

/** Creates or refreshes the open cart of this visitor (same browser session). Prices come from the DB. */
export async function saveCheckoutContact(contact: CartContact, items: { variantId: number; quantity: number }[]): Promise<void> {
  const { sessionId, utm } = await readAttribution();
  const pricing = await priceCart({ items });
  if (!pricing.lines.length || !sessionId) return;
  const lines: SavedCartItem[] = pricing.lines.map(l => ({
    variantId: l.variantId, quantity: l.quantity, productId: l.productId, title: l.title, variantTitle: l.variantTitle, imageUrl: l.imageUrl, priceCents: l.priceCents,
  }));
  const values = {
    email: contact.email.trim().toLowerCase(), name: contact.name.trim(), phone: contact.phone.replace(/\D/g, '') || null,
    acceptsMarketing: contact.acceptsMarketing, items: lines, subtotalCents: pricing.subtotalCents, utm, updatedAt: new Date(),
  };
  // the browser session is the owner of the cart: a typed e-mail alone never changes somebody else's cart
  const updated = await db.update(c).set(values).where(and(eq(c.sessionId, sessionId), eq(c.status, 'open'))).returning({ id: c.id });
  if (!updated.length) await db.insert(c).values({ ...values, token: randomToken(), sessionId });
}

/** An order was created: carts that were contacted become "recuperado", the others are just deleted (normal purchase). */
export async function closeCartsForOrder(orderId: number, email: string, sessionId: string | null): Promise<void> {
  const mine = or(eq(c.email, email.trim().toLowerCase()), sessionId ? eq(c.sessionId, sessionId) : undefined);
  await db.update(c).set({ status: 'recovered', orderId, updatedAt: new Date() })
    .where(and(eq(c.status, 'open'), mine, sql`(${c.contactedAt} is not null or ${c.emailSentAt} is not null)`));
  await db.delete(c).where(and(eq(c.status, 'open'), mine));
}

/** Products of a saved cart, re-priced now. No personal data: whoever has the link only sees products. */
export async function loadSavedCart(token: string, markOpened = true) {
  if (!/^[\w-]{16,128}$/.test(token)) return null;
  const [row] = await db.select({ id: c.id, items: c.items }).from(c).where(eq(c.token, token)).limit(1);
  if (!row) return null;
  const { lines } = await priceCart({ items: row.items.map(i => ({ variantId: i.variantId, quantity: i.quantity })) });
  if (markOpened) await db.update(c).set({ openedAt: sql`coalesce(${c.openedAt}, now())` }).where(eq(c.id, row.id));
  return lines.map(l => ({
    variantId: l.variantId, productId: l.productId, handle: l.handle, title: l.title, variantTitle: l.variantTitle, imageUrl: l.imageUrl,
    priceCents: l.priceCents, compareAtCents: l.compareAtCents, quantity: l.quantity, maxStock: l.maxStock,
  }));
}

/** One reminder per cart, 1 h to 3 days after it stopped, only for who ticked "quero receber novidades". Needs Resend. */
export async function sendCartReminders(limit = 30): Promise<{ sent: number }> {
  if (!(await loadIntegration('resend')).configured) return { sent: 0 };
  // claims the rows first (email_sent_at), so two runs at the same time never send twice
  const rows = await db.execute<{ id: number; token: string; email: string; name: string; items: SavedCartItem[]; subtotal_cents: number }>(sql`
    update abandoned_carts set email_sent_at = now() where id in (
      select a.id from abandoned_carts a where a.status = 'open' and a.accepts_marketing and a.email_sent_at is null and a.contacted_at is null
        and a.updated_at < now() - interval '1 hour' and a.updated_at > now() - interval '3 days'
        and not exists (select 1 from orders o where lower(o.email) = a.email and o.created_at > a.created_at)
      order by a.updated_at limit ${limit} for update skip locked)
    returning id, token, email, name, items, subtotal_cents`);
  if (!rows.length) return { sent: 0 };
  const brand = await getBrand();
  let sent = 0;
  for (const r of rows) {
    const t = cartReminderEmail(brand, { name: r.name, subtotalCents: Number(r.subtotal_cents), items: r.items }, { cart: cartUrl(r.token) });
    const res = await sendEmailResult({ to: r.email, subject: t.subject, html: t.html, text: t.text, replyTo: brand.contactEmail || undefined });
    if (res.ok) sent++;
    else await db.update(c).set({ emailSentAt: null }).where(eq(c.id, r.id)); // try again next time
  }
  return { sent };
}
