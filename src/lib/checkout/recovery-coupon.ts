import 'server-only';
// Coupon for who made a Pix and did not pay (Ofertas saved in settings.offers.recovery, edited at /admin/carrinhos/).
// One single-use code per order (coupons.order_id, code "PIX…"), linked to /voltar/<token>/, which opens the checkout already filled.
// The thank-you coupon uses the same column with code "VOLTA…" and only for paid orders: this one is deleted when she pays.
import { randomInt } from 'node:crypto';
import { and, asc, eq, sql } from 'drizzle-orm';
import { db, schema } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { decrypt, maskCpf } from '@/lib/crypto';
import type { Address } from '@/lib/db/schema';
import { priceCart, publicLines } from './pricing';
import { isRecoveryCode, RECOVERY_CODE_SQL, reviveUntil } from './revive';
import { siteUrl } from './site';

type Order = typeof schema.orders.$inferSelect;
const c = schema.coupons;
const CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const DAY = 86_400_000;
/** Days without a new coupon for who already bought with one: nobody learns to wait for it. */
const AGAIN_DAYS = 60;

export const comeBackUrl = (token: string) => siteUrl(`/voltar/${token}/`);

export type RecoveryOffer = { code: string; percent: number; endsAt: Date; url: string; /** total with the coupon; null when it can only be known at the checkout */ totalCents: number | null };

/** What she pays with the coupon, same math as priceCart. `null` total: checkout offers go back to the normal price. */
function withCoupon(o: Order, items: { offer: string | null }[], percent: number, stack: boolean, created: { goodsDiscountCents?: number; pixDiscountPercent?: number }) {
  const goods = created.goodsDiscountCents ?? o.discountCents;
  const own = o.discounts.filter(d => d.kind === 'coupon').reduce((n, d) => n + d.cents, 0);
  const others = stack ? goods - own : 0;
  const base = o.subtotalCents - others;
  const now = base - Math.round((base * percent) / 100);
  const total = now + o.shippingCents - Math.floor((now * (created.pixDiscountPercent ?? 0)) / 100);
  return { better: now < o.subtotalCents - goods, total: items.some(i => i.offer) ? null : total };
}

/**
 * Creates (or finds) the coupon of this unpaid order. Null when it is turned off, when she already has a bigger discount, when
 * the order was made with one of these coupons or when she used one not long ago.
 */
export async function recoveryOffer(orderId: number, opts: { startsAt?: Date; /** at least this long to use it */ minHours?: number } = {}): Promise<RecoveryOffer | null> {
  const { recovery, stack } = (await getSettings()).offers;
  if (!recovery.enabled) return null;
  const [o] = await db.select().from(schema.orders).where(eq(schema.orders.id, orderId)).limit(1);
  if (!o || o.paidAt || o.parentOrderId || o.paymentMethod !== 'pix' || isRecoveryCode(o.couponCode)) return null;
  const [items, [created], [again]] = await Promise.all([
    db.select({ offer: schema.orderItems.offer }).from(schema.orderItems).where(eq(schema.orderItems.orderId, o.id)),
    db.select({ data: schema.orderEvents.data }).from(schema.orderEvents).where(and(eq(schema.orderEvents.orderId, o.id), eq(schema.orderEvents.type, 'created'))).limit(1),
    db.execute<{ n: number }>(sql`select count(*)::int as n from orders where lower(email) = lower(${o.email}) and paid_at > now() - make_interval(days => ${AGAIN_DAYS}) and coupon_code ~ ${RECOVERY_CODE_SQL}`),
  ]);
  if (Number(again?.n) > 0) return null;

  const find = async () => (await db.select().from(c).where(eq(c.orderId, o.id)).limit(1))[0];
  let row = await find();
  const percent = row ? row.value : recovery.percent;
  const math = withCoupon(o, items, percent, stack, (created?.data ?? {}) as { goodsDiscountCents?: number });
  if (!math.better) return null;
  const startsAt = opts.startsAt ?? new Date();
  const endsAt = new Date(Math.max(reviveUntil(o.createdAt).getTime(), startsAt.getTime() + (opts.minHours ?? 0) * 3_600_000));
  if (endsAt.getTime() < Date.now()) return null;
  if (!row) {
    const code = `PIX${Array.from({ length: 7 }, () => CHARS[randomInt(CHARS.length)]).join('')}`;
    await db.insert(c).values({ code, type: 'percent', value: percent, maxUses: 1, startsAt, endsAt, orderId: o.id }).onConflictDoNothing();
  } else if (isRecoveryCode(row.code)) {
    // never takes back what an e-mail already promised: only opens sooner and lasts longer
    await db.update(c).set({ startsAt: sql`least(${c.startsAt}, ${startsAt.toISOString()}::timestamptz)`, endsAt: sql`greatest(${c.endsAt}, ${endsAt.toISOString()}::timestamptz)` }).where(eq(c.id, row.id));
  }
  row = await find();
  if (!row || !isRecoveryCode(row.code) || !row.isActive || row.usedCount > 0 || !row.endsAt) return null;
  return { code: row.code, percent: row.value, endsAt: row.endsAt, url: comeBackUrl(o.publicToken), totalCents: math.total };
}

/** She paid: the coupons that were waiting for her (any order of the same e-mail) are gone. The used ones stay for the reports. */
export async function dropRecoveryCoupons(orderId: number): Promise<void> {
  await db.execute(sql`delete from coupons where used_count = 0 and code ~ ${RECOVERY_CODE_SQL} and order_id in (
    select id from orders where lower(email) = (select lower(email) from orders where id = ${orderId}))`);
}

export type ComeBack =
  | { go: string }
  | { items: ReturnType<typeof publicLines>; code: string; percent: number; from: string; cpfMasked: string | null; contact: { email: string; name: string; phone: string }; address: Pick<Address, 'cep' | 'street' | 'number' | 'district' | 'city' | 'state'> & { complement: string } };

/** What /voltar/<token>/ needs to fill the checkout, or where to send her instead. The CPF never goes to the browser. */
export async function comeBack(token: string): Promise<ComeBack | null> {
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return null;
  const [o] = await db.select().from(schema.orders).where(eq(schema.orders.publicToken, token)).limit(1);
  if (!o) return null;
  const own = { go: `/pedido/${o.publicToken}/` };
  if (o.paidAt) return own;
  const [row] = await db.select().from(c).where(eq(c.orderId, o.id)).limit(1);
  const now = Date.now();
  if (!row || !isRecoveryCode(row.code)) return own;
  if (row.usedCount > 0) {
    // she already made the new order with it: that is the one to pay
    const [next] = await db.execute<{ public_token: string }>(sql`select public_token from orders where coupon_code = ${row.code} and lower(email) = lower(${o.email}) order by id desc limit 1`);
    return next ? { go: `/pedido/${next.public_token}/` } : own;
  }
  if (!row.isActive || (row.startsAt && row.startsAt.getTime() > now) || !row.endsAt || row.endsAt.getTime() < now) return own;
  const items = await db.select({ variantId: schema.orderItems.variantId, quantity: schema.orderItems.quantity }).from(schema.orderItems)
    .where(eq(schema.orderItems.orderId, o.id)).orderBy(asc(schema.orderItems.id));
  const { lines } = await priceCart({ items: items.flatMap(i => (i.variantId ? [{ variantId: i.variantId, quantity: i.quantity }] : [])) });
  let cpfMasked: string | null = null;
  try { cpfMasked = o.cpfEncrypted ? maskCpf(decrypt(o.cpfEncrypted)) : null; } catch { /* she types it again */ }
  const a = o.shippingAddress;
  return {
    items: publicLines(lines), code: row.code, percent: row.value, from: o.publicToken, cpfMasked,
    contact: { email: o.email, name: o.name, phone: (o.phone ?? '').replace(/\D/g, '') },
    address: { cep: a.cep, street: a.street, number: a.number, complement: a.complement ?? '', district: a.district, city: a.city, state: a.state },
  };
}

/** CPF of the order she came back from, so she does not type it again. Only for the same person (e-mail or phone). */
export async function cpfFromOrder(token: string, who: { email?: unknown; phone?: unknown }): Promise<string | null> {
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return null;
  const [o] = await db.select().from(schema.orders).where(eq(schema.orders.publicToken, token)).limit(1);
  if (!o?.cpfEncrypted || Date.now() - o.createdAt.getTime() > 30 * DAY) return null;
  const digits = (v: unknown) => String(v ?? '').replace(/\D/g, '');
  const same = String(who.email ?? '').trim().toLowerCase() === o.email.toLowerCase() || (!!o.phone && digits(who.phone) === digits(o.phone));
  if (!same) return null;
  try { return decrypt(o.cpfEncrypted); } catch { return null; }
}
