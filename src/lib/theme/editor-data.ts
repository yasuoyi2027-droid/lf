import 'server-only';
// Lists the editor needs for its pickers (products, collections, pages) in three small queries.
import { asc, desc, eq, sql } from 'drizzle-orm';
import { db, schema } from '@/lib/db';

export type EdProduct = { id: number; title: string; handle: string; image: string | null; price: number | null; active: boolean };
export type EdCollection = { id: number; title: string; handle: string; path: string; depth: number; image: string | null; count: number };
export type EdPage = { id: number; title: string; handle: string; visible: boolean };

export async function editorLists() {
  const p = schema.products;
  const [products, cols, pages] = await Promise.all([
    db.select({
      id: p.id, title: p.title, handle: p.handle, status: p.status,
      image: sql<string | null>`(select url from product_images i where i.product_id = products.id order by position limit 1)`,
      price: sql<number | null>`(select min(price_cents) from product_variants v where v.product_id = products.id)`,
    }).from(p).where(sql`${p.status} <> 'archived'`).orderBy(asc(p.position), desc(p.id)),
    db.select({
      id: schema.collections.id, title: schema.collections.title, handle: schema.collections.handle, parentId: schema.collections.parentId,
      imageUrl: schema.collections.imageUrl, visible: schema.collections.isVisible,
      count: sql<number>`(select count(*)::int from product_collections pc join products pr on pr.id = pc.product_id where pc.collection_id = collections.id and pr.status = 'active')`,
      cover: sql<string | null>`(select i.url from product_collections pc join products pr on pr.id = pc.product_id join product_images i on i.product_id = pr.id where pc.collection_id = collections.id and pr.status = 'active' order by pc.position, i.position limit 1)`,
    }).from(schema.collections).where(eq(schema.collections.isVisible, true)).orderBy(asc(schema.collections.position), asc(schema.collections.id)),
    db.select({ id: schema.pages.id, title: schema.pages.title, handle: schema.pages.handle, visible: schema.pages.isVisible }).from(schema.pages).orderBy(asc(schema.pages.title)),
  ]);
  const collections: EdCollection[] = [];
  const walk = (parent: number | null, depth: number, prefix: string) => {
    for (const c of cols.filter(r => (r.parentId ?? null) === parent)) {
      const path = `${prefix}/${c.handle}`;
      collections.push({ id: c.id, title: c.title.replace(/\s+/g, ' ').trim(), handle: c.handle, path: path + '/', depth, image: c.imageUrl || c.cover, count: c.count });
      if (depth < 4) walk(c.id, depth + 1, path);
    }
  };
  walk(null, 0, '');
  return {
    products: products.map(x => ({ id: x.id, title: x.title, handle: x.handle, image: x.image, price: x.price, active: x.status === 'active' })) as EdProduct[],
    collections,
    pages: pages as EdPage[],
  };
}
