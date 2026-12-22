import 'server-only';
// Product reviews. Only 'approved' reviews are public. Public submissions and order-link submissions are saved as 'pending'.
import { and, asc, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { db, schema } from '@/lib/db';

const { reviews } = schema;

export type Rating = { avg: number; count: number };
export type PublicReview = {
  id: number; name: string; rating: number; title: string | null; body: string; photoUrls: string[];
  verifiedPurchase: boolean; adminReply: string | null; createdAt: string;
  /** imported: where it came from. null = written on this store */
  source: string | null;
};
export type ReviewSummary = Rating & { /** only the ones written on this store (Google must not get the imported ones) */ own: Rating; dist: [number, number, number, number, number]; items: PublicReview[] };

/** Average + count of approved reviews for many products at once. */
export async function getRatings(productIds: number[]): Promise<Map<number, Rating>> {
  const out = new Map<number, Rating>();
  if (!productIds.length) return out;
  const rows = await db.select({
    productId: reviews.productId,
    avg: sql<string>`avg(${reviews.rating})`,
    count: sql<number>`count(*)::int`,
  }).from(reviews).where(and(inArray(reviews.productId, productIds), eq(reviews.status, 'approved'))).groupBy(reviews.productId);
  for (const r of rows) out.set(r.productId, { avg: Math.round(Number(r.avg) * 10) / 10, count: Number(r.count) });
  return out;
}

export async function getProductReviews(productId: number, limit = 50): Promise<ReviewSummary> {
  const [items, dist, own] = await Promise.all([
    db.select().from(reviews).where(and(eq(reviews.productId, productId), eq(reviews.status, 'approved')))
      .orderBy(desc(reviews.verifiedPurchase), desc(reviews.createdAt)).limit(limit),
    db.select({ rating: reviews.rating, n: sql<number>`count(*)::int` }).from(reviews)
      .where(and(eq(reviews.productId, productId), eq(reviews.status, 'approved'))).groupBy(reviews.rating),
    db.select({ avg: sql<string | null>`avg(${reviews.rating})`, n: sql<number>`count(*)::int` }).from(reviews).where(and(eq(reviews.productId, productId), eq(reviews.status, 'approved'), isNull(reviews.source))),
  ]);
  const d: [number, number, number, number, number] = [0, 0, 0, 0, 0];
  let sum = 0, count = 0;
  for (const r of dist) {
    const k = Math.min(5, Math.max(1, r.rating));
    d[k - 1] += Number(r.n); sum += k * Number(r.n); count += Number(r.n);
  }
  return {
    avg: count ? Math.round((sum / count) * 10) / 10 : 0, count, dist: d,
    own: { avg: Math.round(Number(own[0]?.avg ?? 0) * 10) / 10, count: Number(own[0]?.n ?? 0) },
    items: items.map(r => ({
      id: r.id, name: r.name, rating: r.rating, title: r.title, body: r.body, photoUrls: r.photoUrls,
      verifiedPurchase: r.verifiedPurchase, adminReply: r.adminReply, createdAt: r.createdAt.toISOString(), source: r.source,
    })),
  };
}

export async function createReview(input: {
  productId: number; name: string; email: string | null; rating: number; title: string | null; body: string;
  orderId?: number | null; verifiedPurchase?: boolean;
}) {
  await db.insert(reviews).values({
    productId: input.productId, name: input.name, email: input.email, rating: Math.min(5, Math.max(1, Math.round(input.rating))),
    title: input.title, body: input.body, orderId: input.orderId ?? null, verifiedPurchase: !!input.verifiedPurchase, status: 'pending',
  });
}

/** Order (by its public token) with the products the customer can still rate. */
export async function getOrderForReview(token: string) {
  if (!/^[A-Za-z0-9_-]{8,128}$/.test(token)) return null;
  const [order] = await db.select({ id: schema.orders.id, number: schema.orders.number, name: schema.orders.name, email: schema.orders.email, status: schema.orders.status })
    .from(schema.orders).where(eq(schema.orders.publicToken, token)).limit(1);
  if (!order) return null;
  const items = await db.select({ productId: schema.orderItems.productId, title: schema.orderItems.title, variantTitle: schema.orderItems.variantTitle, imageUrl: schema.orderItems.imageUrl })
    .from(schema.orderItems).where(eq(schema.orderItems.orderId, order.id)).orderBy(asc(schema.orderItems.id));
  const productIds = [...new Set(items.map(i => i.productId).filter((x): x is number => x != null))];
  const [prods, done] = productIds.length ? await Promise.all([
    db.select({ id: schema.products.id, handle: schema.products.handle, title: schema.products.title }).from(schema.products).where(inArray(schema.products.id, productIds)),
    db.select({ productId: reviews.productId }).from(reviews).where(and(eq(reviews.orderId, order.id), inArray(reviews.productId, productIds))),
  ]) : [[], []];
  const reviewed = new Set(done.map(d => d.productId));
  const seen = new Set<number>();
  const list = items.flatMap(i => {
    if (i.productId == null || seen.has(i.productId)) return [];
    seen.add(i.productId);
    const p = prods.find(x => x.id === i.productId);
    if (!p) return [];
    return [{ productId: p.id, handle: p.handle, title: p.title, imageUrl: i.imageUrl, reviewed: reviewed.has(p.id) }];
  });
  return { ...order, items: list };
}

export const REVIEWABLE_STATUSES = ['paid', 'processing', 'shipped', 'delivered'] as const;
