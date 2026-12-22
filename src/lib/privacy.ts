import 'server-only';
import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { decrypt } from '@/lib/crypto';

// LGPD tools: a customer's data export (art. 18, II/V), anonymization on request (art. 18, IV/VI), and retention
// clean-up of technical tables. Orders are KEPT (fiscal/consumer-law obligation, art. 16, I) but lose the personal data.

const norm = (e: string) => e.trim().toLowerCase();
const cpfOf = (enc: string | null) => { if (!enc) return null; try { return decrypt(enc); } catch { return null; } };

/** Everything the store holds about one e-mail, as plain JSON (CPF decrypted: this goes to the person herself). */
export async function exportCustomerData(emailRaw: string) {
  const email = norm(emailRaw);
  const q = <T extends Record<string, unknown>>(s: ReturnType<typeof sql>) => db.execute<T>(s).then(r => [...r]);
  const [customers, orders, reviews, messages, newsletter, carts, alerts, chats, exchanges] = await Promise.all([
    q<{ cpf_encrypted: string | null }>(sql`select id, email, name, phone, cpf_encrypted, accepts_marketing, favorite_ids, last_login_at, created_at from customers where lower(email) = ${email}`),
    q<{ id: number; cpf_encrypted: string | null }>(sql`select id, number, created_at, status, payment_status, payment_method, total_cents, name, email, phone, cpf_encrypted, shipping_address, customer_note, tracking_code, paid_at, shipped_at, delivered_at, cancelled_at from orders where lower(email) = ${email} order by created_at`),
    q(sql`select id, product_id, rating, title, body, name, email, status, created_at from reviews where lower(email) = ${email}`),
    q(sql`select id, name, email, phone, message, created_at from contact_messages where lower(email) = ${email}`),
    q(sql`select email, source, created_at from newsletter_subscribers where lower(email) = ${email}`),
    q(sql`select email, name, phone, items, subtotal_cents, status, created_at from abandoned_carts where email = ${email}`),
    q(sql`select product_id, variant_id, contact, created_at, notified_at from stock_alerts where contact = ${email}`),
    q(sql`select c.id, c.name, c.email, c.phone, c.status, c.created_at, (select coalesce(json_agg(json_build_object('from', m.sender, 'text', m.body, 'at', m.created_at) order by m.id), '[]'::json) from chat_messages m where m.chat_id = c.id) as messages
      from chats c where lower(c.email) = ${email} or c.customer_id in (select id from customers where lower(email) = ${email})`),
    q(sql`select x.id, x.order_id, x.kind, x.items, x.message, x.status, x.reply, x.posting_code, x.created_at from exchanges x join orders o on o.id = x.order_id where lower(o.email) = ${email}`),
  ]);
  const ids = orders.map(o => o.id);
  const items = ids.length ? await q(sql`select order_id, title, variant_title, sku, price_cents, quantity from order_items where order_id in ${sql.raw(`(${ids.map(Number).join(',')})`)}`) : [];
  return {
    generatedAt: new Date().toISOString(),
    email,
    customer: customers.map(({ cpf_encrypted, ...c }) => ({ ...c, cpf: cpfOf(cpf_encrypted) })),
    orders: orders.map(({ cpf_encrypted, ...o }) => ({ ...o, cpf: cpfOf(cpf_encrypted), items: items.filter(i => i.order_id === o.id) })),
    reviews, contactMessages: messages, newsletter, savedCarts: carts, stockAlerts: alerts, chats, exchanges,
  };
}

/** Removes the personal data of one e-mail. Orders stay (numbers, values, products) with anonymous customer data. */
export async function anonymizeCustomer(emailRaw: string): Promise<{ orders: number; reviews: number; messages: number }> {
  const email = norm(emailRaw);
  const anon = `anonimizado-${randomUUID().slice(0, 8)}@anonimizado.invalid`;
  return db.transaction(async tx => {
    // read before the e-mail is replaced below
    await tx.execute(sql`delete from chats where lower(email) = ${email} or customer_id in (select id from customers where lower(email) = ${email})`);
    await tx.execute(sql`update exchanges set message = null, reply = null where order_id in (select id from orders where lower(email) = ${email})`);
    await tx.execute(sql`delete from customer_sessions where customer_id in (select id from customers where lower(email) = ${email})`);
    await tx.execute(sql`delete from customer_codes where email = ${email}`);
    const orders = await tx.execute(sql`
      update orders set email = ${anon}, name = 'Cliente anonimizada', phone = null, cpf_encrypted = null, customer_note = null,
        shipping_address = jsonb_build_object('name', 'Cliente anonimizada', 'cep', '', 'street', '', 'number', '', 'district', '',
          'city', coalesce(shipping_address->>'city', ''), 'state', coalesce(shipping_address->>'state', '')),
        tracking = '{}'::jsonb, updated_at = now()
      where lower(email) = ${email} returning id`);
    const reviews = await tx.execute(sql`update reviews set email = ${anon}, name = 'Cliente' where lower(email) = ${email} returning id`);
    const messages = await tx.execute(sql`delete from contact_messages where lower(email) = ${email} returning id`);
    await tx.execute(sql`delete from newsletter_subscribers where lower(email) = ${email}`);
    // WhatsApp requests of the same person: found by the phones this e-mail used (read before the rows below are cleaned)
    await tx.execute(sql`delete from stock_alerts where contact = ${email} or contact in (select regexp_replace(phone, '\\D', '', 'g') from customers where lower(email) = ${email} and phone is not null)`);
    await tx.execute(sql`delete from abandoned_carts where email = ${email}`);
    // the row stays (orders point to it) but carries no personal data
    await tx.execute(sql`update customers set email = ${anon}, name = 'Cliente anonimizada', phone = null, cpf_encrypted = null, accepts_marketing = false, favorite_ids = '{}', last_login_at = null where lower(email) = ${email}`);
    return { orders: orders.length, reviews: reviews.length, messages: messages.length };
  });
}

/** Daily clean-up (cron): technical data kept only as long as it is useful. */
export async function runRetention() {
  const del = async (s: ReturnType<typeof sql>) => (await db.execute(s)).length;
  return {
    rateLimits: await del(sql`delete from rate_limits where window_start < now() - interval '2 days' returning key`),
    presence: await del(sql`delete from presence where seen_at < now() - interval '1 hour' returning session_id`),
    // visit analytics (anonymous session ids, paths, UTM): 13 months, enough for year-over-year reports
    analyticsEvents: await del(sql`delete from analytics_events where created_at < now() - interval '13 months' returning id`),
    // raw gateway notifications (may contain payer e-mail/name): 90 days, after that the order itself is the record
    webhookEvents: await del(sql`delete from webhook_events where created_at < now() - interval '90 days' returning id`),
    // carts that never became an order: 90 days. "Avise-me": 30 days after the notice, 1 year when it never came back
    abandonedCarts: await del(sql`delete from abandoned_carts where updated_at < now() - interval '90 days' returning id`),
    stockAlerts: await del(sql`delete from stock_alerts where notified_at < now() - interval '30 days' or created_at < now() - interval '1 year' returning id`),
    // chat: 1 year after the last message. Login codes last 10 minutes
    chats: await del(sql`delete from chats where last_message_at < now() - interval '1 year' returning id`),
    customerSessions: await del(sql`delete from customer_sessions where expires_at < now() returning id`),
    customerCodes: await del(sql`delete from customer_codes where expires_at < now() returning email`),
    // who entered the panel and what they did: 1 year
    securityLog: await del(sql`delete from security_log where at < now() - interval '1 year' returning id`),
    adminSessions: await del(sql`delete from admin_sessions where expires_at < now() returning id`),
  };
}
