import 'server-only';
import { desc, eq, isNull, sql } from 'drizzle-orm';
import { db, schema } from '@/lib/db';

const PAID = sql.raw(`('paid','processing','shipped','delivered')`);
const ymd = (d: Date | null) => (d ? new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(d) : null);

function select() {
  return db.select({
    id: schema.coupons.id, code: schema.coupons.code, type: schema.coupons.type, value: schema.coupons.value, minSubtotalCents: schema.coupons.minSubtotalCents,
    maxUses: schema.coupons.maxUses, usedCount: schema.coupons.usedCount, startsAt: schema.coupons.startsAt, endsAt: schema.coupons.endsAt, isActive: schema.coupons.isActive,
    paidOrders: sql<number>`(select count(*)::int from orders o where upper(o.coupon_code) = coupons.code and o.status in ${PAID})`,
    revenue: sql<number>`(select coalesce(sum(o.total_cents),0)::int from orders o where upper(o.coupon_code) = coupons.code and o.status in ${PAID})`,
    discountGiven: sql<number>`(select coalesce(sum(o.discount_cents),0)::int from orders o where upper(o.coupon_code) = coupons.code and o.status in ${PAID})`,
  }).from(schema.coupons);
}

export type CouponRow = Awaited<ReturnType<typeof listCoupons>>[number];

export async function listCoupons() {
  const rows = await select().where(isNull(schema.coupons.orderId)).orderBy(desc(schema.coupons.createdAt));
  return rows.map(r => ({ ...r, startsAt: ymd(r.startsAt), endsAt: ymd(r.endsAt) }));
}

export async function getCoupon(id: number) {
  const [r] = await select().where(eq(schema.coupons.id, id)).limit(1);
  return r ? { ...r, startsAt: ymd(r.startsAt), endsAt: ymd(r.endsAt) } : null;
}
