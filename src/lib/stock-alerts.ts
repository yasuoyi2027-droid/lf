import 'server-only';
// "Avise-me quando chegar": requests from the product page, e-mail sent when the variant is back in stock.
// WhatsApp requests are answered by the store in /admin/avise-me/ (one click opens the ready message).
import { after } from 'next/server';
import { eq, inArray, sql } from 'drizzle-orm';
import { db, schema } from '@/lib/db';
import { variantLabel } from '@/lib/colors';
import { siteUrl } from '@/lib/checkout/site';
import { getBrand, sendEmailResult } from '@/lib/email';
import { backInStockEmail } from '@/lib/email/templates';
import { loadIntegration } from '@/lib/integrations/config';

/** "maria@x.com" or "(37) 99999-9999" -> channel + normalized contact; null when it is neither. */
export function parseContact(raw: string): { channel: 'email' | 'whatsapp'; contact: string } | null {
  const v = raw.trim().toLowerCase();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) && v.length <= 200) return { channel: 'email', contact: v };
  if (!/^[\d\s()+.-]+$/.test(v)) return null;
  const d = v.replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '');
  return /^[1-9]\d{9,10}$/.test(d) ? { channel: 'whatsapp', contact: d } : null;
}

export async function addStockAlert(variantId: number, contact: { channel: 'email' | 'whatsapp'; contact: string }): Promise<'ok' | 'gone'> {
  const [v] = await db.select({ id: schema.productVariants.id, productId: schema.productVariants.productId, status: schema.products.status })
    .from(schema.productVariants).innerJoin(schema.products, eq(schema.products.id, schema.productVariants.productId)).where(eq(schema.productVariants.id, variantId)).limit(1);
  if (!v || v.status !== 'active') return 'gone';
  // asking again after having been notified opens a new request
  await db.insert(schema.stockAlerts).values({ productId: v.productId, variantId, ...contact })
    .onConflictDoUpdate({ target: [schema.stockAlerts.variantId, schema.stockAlerts.contact], set: { notifiedAt: null, createdAt: sql`case when ${schema.stockAlerts.notifiedAt} is null then ${schema.stockAlerts.createdAt} else now() end` } });
  return 'ok';
}

/** Sends the e-mails of every variant that is available again. Safe to call often (each request is sent once). */
export async function notifyBackInStock(limit = 100): Promise<{ sent: number }> {
  if (!(await loadIntegration('resend')).configured) return { sent: 0 };
  const rows = await db.execute<{ id: number; contact: string; variant_id: number }>(sql`
    update stock_alerts set notified_at = now() where id in (
      select a.id from stock_alerts a join product_variants v on v.id = a.variant_id join products p on p.id = a.product_id
      where a.notified_at is null and a.channel = 'email' and p.status = 'active' and (v.stock > 0 or not v.track_stock)
      order by a.created_at limit ${limit} for update of a skip locked)
    returning id, contact, variant_id`);
  if (!rows.length) return { sent: 0 };
  const info = await db.execute<{ id: number; title: string; handle: string; option_values: string[]; price_cents: number; image: string | null }>(sql`
    select v.id, p.title, p.handle, v.option_values, v.price_cents,
      (select i.url from product_images i where i.product_id = p.id order by (i.position = coalesce(v.image_position, 1)) desc, i.position limit 1) as image
    from product_variants v join products p on p.id = v.product_id where ${inArray(sql`v.id`, [...new Set(rows.map(r => Number(r.variant_id)))])}`);
  const brand = await getBrand();
  let sent = 0;
  for (const r of rows) {
    const v = info.find(x => Number(x.id) === Number(r.variant_id));
    if (!v) continue;
    const t = backInStockEmail(brand, { title: v.title, variantTitle: variantLabel(v.option_values) || null, imageUrl: v.image, priceCents: Number(v.price_cents), quantity: 1 }, { product: siteUrl(`/produtos/${v.handle}/`) });
    const res = await sendEmailResult({ to: r.contact, subject: t.subject, html: t.html, text: t.text, replyTo: brand.contactEmail || undefined });
    if (res.ok) sent++;
    else await db.update(schema.stockAlerts).set({ notifiedAt: null }).where(eq(schema.stockAlerts.id, Number(r.id)));
  }
  return { sent };
}

/** After the admin (or a sync) changed stock: notify in the background, never blocking or failing the save. */
export function queueBackInStock() {
  const run = () => notifyBackInStock().then(() => {}, e => console.error('[avise-me]', e));
  try { after(run); } catch { void run(); }
}
