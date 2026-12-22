import 'server-only';
import { and, count, desc, eq, sql, type SQL } from 'drizzle-orm';
import { db, schema } from '@/lib/db';

export const REVIEWS_PAGE = 25;
export const REVIEW_TABS = { pending: 'Para aprovar', approved: 'Aprovadas', rejected: 'Rejeitadas' } as const;
export type ReviewTab = keyof typeof REVIEW_TABS;

const r = schema.reviews;
const cols = {
  id: r.id, name: r.name, email: r.email, rating: r.rating, title: r.title, body: r.body, photoUrls: r.photoUrls, status: r.status,
  verifiedPurchase: r.verifiedPurchase, source: r.source, adminReply: r.adminReply, createdAt: r.createdAt, productId: r.productId, productTitle: schema.products.title, productHandle: schema.products.handle,
  productImage: sql<string | null>`(select url from product_images i where i.product_id = reviews.product_id order by position limit 1)`,
  orderId: r.orderId,
};

export async function listReviews(sp: Record<string, string | undefined>) {
  const status: ReviewTab = sp.status && sp.status in REVIEW_TABS ? (sp.status as ReviewTab) : 'pending';
  const page = Math.max(1, Number(sp.page) || 1);
  const w: SQL[] = [eq(r.status, status)];
  if (sp.produto && /^\d+$/.test(sp.produto)) w.push(eq(r.productId, Number(sp.produto)));
  if (sp.notas && /^[1-5]$/.test(sp.notas)) w.push(eq(r.rating, Number(sp.notas)));
  const where = and(...w);
  const [rows, [total], counts, products] = await Promise.all([
    db.select(cols).from(r).innerJoin(schema.products, eq(schema.products.id, r.productId)).where(where).orderBy(desc(r.createdAt)).limit(REVIEWS_PAGE).offset((page - 1) * REVIEWS_PAGE),
    db.select({ n: count() }).from(r).where(where),
    db.select({ status: r.status, n: count() }).from(r).groupBy(r.status),
    db.selectDistinct({ id: schema.products.id, title: schema.products.title }).from(r).innerJoin(schema.products, eq(schema.products.id, r.productId)).orderBy(schema.products.title),
  ]);
  return { status, page, rows, total: total?.n ?? 0, counts: Object.fromEntries(counts.map(x => [x.status, x.n])) as Record<string, number>, products };
}

export async function getReview(id: number) {
  const [row] = await db.select(cols).from(r).innerJoin(schema.products, eq(schema.products.id, r.productId)).where(eq(r.id, id)).limit(1);
  return row ?? null;
}

export type ReviewRow = NonNullable<Awaited<ReturnType<typeof getReview>>>;
