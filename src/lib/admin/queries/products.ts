import 'server-only';
import { and, asc, count, desc, eq, ilike, inArray, or, sql, type SQL } from 'drizzle-orm';
import { db, schema } from '@/lib/db';

const p = schema.products;
export const PRODUCTS_PAGE = 30;

export async function listProducts(f: { q?: string; status?: string; col?: string; estoque?: string; ordem?: string; page?: string }) {
  const page = Math.max(1, Number(f.page) || 1);
  const w: SQL[] = [];
  if (f.status && ['active', 'draft', 'archived'].includes(f.status)) w.push(eq(p.status, f.status as 'active'));
  if (f.col && /^\d+$/.test(f.col)) w.push(sql`exists (select 1 from product_collections pc where pc.product_id = products.id and pc.collection_id = ${Number(f.col)})`);
  if (f.estoque === 'sem') w.push(sql`not exists (select 1 from product_variants v where v.product_id = products.id and (v.stock > 0 or not v.track_stock))`);
  if (f.estoque === 'baixo') w.push(sql`exists (select 1 from product_variants v where v.product_id = products.id and v.track_stock and v.stock <= 2)`);
  const q = f.q?.trim();
  if (q) {
    const like = `%${q.replace(/[%_\\]/g, m => '\\' + m)}%`;
    w.push(or(ilike(p.title, like), ilike(p.handle, like), sql`exists (select 1 from product_variants v where v.product_id = products.id and v.sku ilike ${like})`, sql`${q.toLowerCase()} = any(${p.tags})`)!);
  }
  const where = w.length ? and(...w) : undefined;
  const order = f.ordem === 'titulo' ? [asc(p.title)] : f.ordem === 'recentes' ? [desc(p.createdAt)] : f.ordem === 'estoque' ? [asc(sql`stock_total`)] : [asc(p.position), desc(p.id)];
  const [rows, [total]] = await Promise.all([
    db.select({
      id: p.id, title: p.title, handle: p.handle, status: p.status, updatedAt: p.updatedAt,
      image: sql<string | null>`(select url from product_images i where i.product_id = products.id order by position limit 1)`,
      variants: sql<{ id: number; title: string; stock: number; trackStock: boolean }[]>`coalesce((select json_agg(json_build_object('id', v.id, 'title', array_to_string(v.option_values, ' / '), 'stock', v.stock, 'trackStock', v.track_stock) order by v.position) from product_variants v where v.product_id = products.id), '[]'::json)`,
      stockTotal: sql<number>`(select coalesce(sum(greatest(stock, 0)), 0)::int from product_variants v where v.product_id = products.id)`.as('stock_total'),
      minPrice: sql<number | null>`(select min(price_cents) from product_variants v where v.product_id = products.id)`,
      maxPrice: sql<number | null>`(select max(price_cents) from product_variants v where v.product_id = products.id)`,
    }).from(p).where(where).orderBy(...order).limit(PRODUCTS_PAGE).offset((page - 1) * PRODUCTS_PAGE),
    db.select({ n: count() }).from(p).where(where),
  ]);
  return { rows, total: total?.n ?? 0, page };
}

export async function getProduct(id: number) {
  const [product] = await db.select().from(p).where(eq(p.id, id)).limit(1);
  if (!product) return null;
  const [options, variants, images, cols] = await Promise.all([
    db.select().from(schema.productOptions).where(eq(schema.productOptions.productId, id)).orderBy(asc(schema.productOptions.position)),
    db.select().from(schema.productVariants).where(eq(schema.productVariants.productId, id)).orderBy(asc(schema.productVariants.position), asc(schema.productVariants.id)),
    db.select().from(schema.productImages).where(eq(schema.productImages.productId, id)).orderBy(asc(schema.productImages.position), asc(schema.productImages.id)),
    db.select({ id: schema.productCollections.collectionId }).from(schema.productCollections).where(eq(schema.productCollections.productId, id)),
  ]);
  return { product, options, variants, images, collectionIds: cols.map(c => c.id) };
}

/** Collections as a flat list ordered like a tree, with depth (for selects and pickers). */
export async function collectionOptions() {
  const rows = await db.select({ id: schema.collections.id, title: schema.collections.title, handle: schema.collections.handle, parentId: schema.collections.parentId, position: schema.collections.position })
    .from(schema.collections).orderBy(asc(schema.collections.position), asc(schema.collections.id));
  const out: { id: number; title: string; handle: string; depth: number; path: string }[] = [];
  const walk = (parent: number | null, depth: number, prefix: string) => {
    for (const r of rows.filter(r => (r.parentId ?? null) === parent)) {
      const path = `${prefix}/${r.handle}`;
      out.push({ id: r.id, title: r.title, handle: r.handle, depth, path: path + '/' });
      if (depth < 5) walk(r.id, depth + 1, path);
    }
  };
  walk(null, 0, '');
  // orphans (parent missing)
  for (const r of rows) if (!out.some(o => o.id === r.id)) out.push({ id: r.id, title: r.title, handle: r.handle, depth: 0, path: `/${r.handle}/` });
  return out;
}

/** Light product list for pickers (home sections, menus, collection ordering). */
export async function productPickerList(ids?: number[]) {
  return db.select({
    id: p.id, title: p.title, handle: p.handle, status: p.status,
    image: sql<string | null>`(select url from product_images i where i.product_id = products.id order by position limit 1)`,
    price: sql<number | null>`(select min(price_cents) from product_variants v where v.product_id = products.id)`,
  }).from(p).where(ids ? (ids.length ? inArray(p.id, ids) : sql`false`) : undefined).orderBy(asc(p.position), desc(p.id));
}
