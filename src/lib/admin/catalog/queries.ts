import 'server-only';
import { sql, type SQL } from 'drizzle-orm';
import { db } from '@/lib/db';
import { BULK_MAX, type BulkProduct } from './bulk';
import { normalizeSort, type CollectionSort } from './sort';

const SOLD_STATUSES = sql`('paid', 'processing', 'shipped', 'delivered')`;

/* ---------------- collections ---------------- */

export type CollectionRow = {
  id: number; title: string; handle: string; parentId: number | null; depth: number; path: string;
  isVisible: boolean; imageUrl: string | null; sort: CollectionSort;
  /** products directly in this collection (any status) */
  total: number;
  /** active products of this collection and its subcollections (what the store counts) */
  activeDeep: number;
  /** first product photos (manual order) for the mosaic */
  photos: string[];
  /** visibility as the store sees it */
  state: 'visible' | 'hidden' | 'parent-hidden' | 'empty';
};

/** Every collection as a flat tree (parents before children), with counts and store visibility. */
export async function collectionsOverview(): Promise<CollectionRow[]> {
  const rows = [...await db.execute<{
    id: number; title: string; handle: string; parent_id: number | null; position: number; is_visible: boolean; image_url: string | null;
    default_sort: string; total: number; photos: string[] | null; active_ids: number[] | null;
  }>(sql`
    select c.id, c.title, c.handle, c.parent_id, c.position, c.is_visible, c.image_url, c.default_sort,
      (select count(*)::int from product_collections pc where pc.collection_id = c.id) as total,
      (select array_agg(p.id) from product_collections pc join products p on p.id = pc.product_id where pc.collection_id = c.id and p.status = 'active') as active_ids,
      (select array_agg(url) from (
        select (select i.url from product_images i where i.product_id = pc.product_id order by i.position, i.id limit 1) as url
        from product_collections pc join products p on p.id = pc.product_id
        where pc.collection_id = c.id order by (p.status = 'active') desc, pc.position limit 8
      ) s where url is not null) as photos
    from collections c order by c.position, c.id`)];

  const kids = new Map<number | null, typeof rows>();
  const ids = new Set(rows.map(r => Number(r.id)));
  for (const r of rows) {
    const pid = r.parent_id != null && ids.has(Number(r.parent_id)) ? Number(r.parent_id) : null;
    kids.set(pid, [...(kids.get(pid) ?? []), r]);
  }
  const out: CollectionRow[] = [];
  const seen = new Set<number>();
  // returns the active product ids of the subtree
  const walk = (pid: number | null, depth: number, prefix: string, parentShown: boolean): Set<number> => {
    const acc = new Set<number>();
    for (const r of kids.get(pid) ?? []) {
      const id = Number(r.id);
      if (seen.has(id)) continue;
      seen.add(id);
      const path = `${prefix}/${r.handle}`;
      const row: CollectionRow = {
        id, title: r.title.replace(/\s+/g, ' ').trim(), handle: r.handle, parentId: pid, depth, path: path + '/',
        isVisible: r.is_visible, imageUrl: r.image_url, sort: normalizeSort(r.default_sort), total: Number(r.total),
        activeDeep: 0, photos: (r.photos ?? []).slice(0, 4), state: 'visible',
      };
      out.push(row);
      const own = new Set((r.active_ids ?? []).map(Number));
      const sub = walk(id, depth + 1, path, parentShown && r.is_visible);
      sub.forEach(x => own.add(x));
      row.activeDeep = own.size;
      row.state = !r.is_visible ? 'hidden' : !parentShown ? 'parent-hidden' : own.size === 0 ? 'empty' : 'visible';
      own.forEach(x => acc.add(x));
    }
    return acc;
  };
  walk(null, 0, '', true);
  return out;
}

export type CatalogProduct = {
  id: number; title: string; handle: string; status: 'active' | 'draft' | 'archived'; image: string | null;
  price: number | null; compareAt: number | null; stock: number; untracked: boolean; variants: number;
  position: number; sold: number; collectionIds: number[];
};

function productSelect(where?: SQL) {
  return sql`
    select p.id, p.title, p.handle, p.status, p.position,
      (select url from product_images i where i.product_id = p.id order by i.position, i.id limit 1) as image,
      (select min(price_cents)::int from product_variants v where v.product_id = p.id) as price,
      (select v.compare_at_cents from product_variants v where v.product_id = p.id order by v.price_cents, v.position limit 1) as compare_at,
      (select coalesce(sum(greatest(stock, 0)), 0)::int from product_variants v where v.product_id = p.id and v.track_stock) as stock,
      exists (select 1 from product_variants v where v.product_id = p.id and not v.track_stock) as untracked,
      (select count(*)::int from product_variants v where v.product_id = p.id) as variants,
      (select coalesce(sum(oi.quantity), 0)::int from order_items oi join orders o on o.id = oi.order_id where oi.product_id = p.id and o.status in ${SOLD_STATUSES}) as sold,
      coalesce((select array_agg(pc.collection_id) from product_collections pc where pc.product_id = p.id), '{}') as collection_ids
    from products p ${where ? sql`where ${where}` : sql``}`;
}

type RawProduct = {
  id: number; title: string; handle: string; status: CatalogProduct['status']; position: number; image: string | null; price: number | null; compare_at: number | null;
  stock: number; untracked: boolean; variants: number; sold: number; collection_ids: number[];
};
const toProduct = (r: RawProduct): CatalogProduct => ({
  id: Number(r.id), title: r.title, handle: r.handle, status: r.status, image: r.image, price: r.price == null ? null : Number(r.price),
  compareAt: r.compare_at == null ? null : Number(r.compare_at), stock: Number(r.stock), untracked: !!r.untracked, variants: Number(r.variants),
  position: Number(r.position), sold: Number(r.sold), collectionIds: (r.collection_ids ?? []).map(Number),
});

/** All products, light (for the picker and the collection editor). */
export async function catalogProducts(): Promise<CatalogProduct[]> {
  const rows = await db.execute<RawProduct>(sql`${productSelect()} order by p.position, p.id desc`);
  return [...rows].map(toProduct);
}

/** Product ids of a collection in manual order. */
export async function collectionProductIds(collectionId: number): Promise<number[]> {
  const rows = await db.execute<{ product_id: number }>(sql`select product_id from product_collections where collection_id = ${collectionId} order by position, product_id`);
  return [...rows].map(r => Number(r.product_id));
}

/* ---------------- products list ---------------- */

export const PRODUCTS_PER_PAGE = 30;
export type ProductTab = 'all' | 'active' | 'draft' | 'soldout' | 'archived';
export type ListRow = CatalogProduct & {
  maxPrice: number | null;
  variantList: { id: number; title: string; stock: number; trackStock: boolean; priceCents: number; compareAtCents: number | null }[];
};

const SOLD_OUT = sql`not exists (select 1 from product_variants v where v.product_id = p.id and (v.stock > 0 or not v.track_stock))`;

type ListFilter = { q?: string; tab?: string; col?: string };

/** Same filter for the list and for "edit everything in bulk". */
function listFilter(f: ListFilter) {
  const tab: ProductTab = (['active', 'draft', 'soldout', 'archived'] as const).find(t => t === f.tab) ?? 'all';
  const base: SQL[] = [];
  if (f.col && /^\d+$/.test(f.col)) base.push(sql`exists (select 1 from product_collections pc where pc.product_id = p.id and pc.collection_id = ${Number(f.col)})`);
  const q = f.q?.trim().slice(0, 100);
  if (q) {
    const like = `%${q.replace(/[%_\\]/g, m => '\\' + m)}%`;
    base.push(sql`(p.title ilike ${like} or p.handle ilike ${like} or exists (select 1 from product_variants v where v.product_id = p.id and v.sku ilike ${like}) or ${q.toLowerCase()} = any(p.tags))`);
  }
  const tabWhere: Record<ProductTab, SQL | null> = {
    all: null, active: sql`p.status = 'active'`, draft: sql`p.status = 'draft'`, archived: sql`p.status = 'archived'`, soldout: sql`p.status <> 'archived' and ${SOLD_OUT}`,
  };
  const join = (parts: (SQL | null)[]) => { const w = parts.filter((x): x is SQL => !!x); return w.length ? sql.join(w, sql` and `) : undefined; };
  return { tab, base: join(base), where: join([...base, tabWhere[tab]]) };
}

export async function productsList(f: ListFilter & { ordem?: string; page?: string }) {
  const page = Math.max(1, Number(f.page) || 1);
  const { tab, base, where } = listFilter(f);
  const order = f.ordem === 'titulo' ? sql`p.title asc` : f.ordem === 'estoque' ? sql`stock asc, p.id` : f.ordem === 'vendidos' ? sql`sold desc, p.position` : f.ordem === 'preco' ? sql`price asc nulls last, p.id` : sql`p.position, p.id desc`;

  const [rows, counts] = await Promise.all([
    db.execute<RawProduct & { max_price: number | null; variant_list: ListRow['variantList'] }>(sql`
      select * from (
        select x.*,
          (select max(price_cents)::int from product_variants v where v.product_id = x.id) as max_price,
          coalesce((select json_agg(json_build_object('id', v.id, 'title', array_to_string(v.option_values, ' / '), 'stock', v.stock, 'trackStock', v.track_stock,
            'priceCents', v.price_cents, 'compareAtCents', v.compare_at_cents) order by v.position, v.id) from product_variants v where v.product_id = x.id), '[]'::json) as variant_list
        from (${productSelect(where)}) x
      ) p order by ${order} limit ${PRODUCTS_PER_PAGE} offset ${(page - 1) * PRODUCTS_PER_PAGE}`),
    db.execute<{ all: number; active: number; draft: number; archived: number; soldout: number }>(sql`
      select count(*)::int as all,
        count(*) filter (where p.status = 'active')::int as active,
        count(*) filter (where p.status = 'draft')::int as draft,
        count(*) filter (where p.status = 'archived')::int as archived,
        count(*) filter (where p.status <> 'archived' and ${SOLD_OUT})::int as soldout
      from products p ${base ? sql`where ${base}` : sql``}`),
  ]);
  const c = [...counts][0] ?? { all: 0, active: 0, draft: 0, archived: 0, soldout: 0 };
  const tabCounts: Record<ProductTab, number> = { all: Number(c.all), active: Number(c.active), draft: Number(c.draft), archived: Number(c.archived), soldout: Number(c.soldout) };
  const list: ListRow[] = [...rows].map(r => ({ ...toProduct(r), maxPrice: r.max_price == null ? null : Number(r.max_price), variantList: r.variant_list }));
  return { rows: list, tab, tabCounts, total: tabCounts[tab], page };
}

/* ---------------- bulk editor ---------------- */

/** Ids of every product of a list filter (all pages), in store order. */
export async function filteredProductIds(f: ListFilter): Promise<number[]> {
  const { where } = listFilter(f);
  const rows = await db.execute<{ id: number }>(sql`select p.id from products p ${where ? sql`where ${where}` : sql``} order by p.position, p.id desc limit ${BULK_MAX}`);
  return [...rows].map(r => Number(r.id));
}

export async function bulkProducts(ids: number[]): Promise<BulkProduct[]> {
  if (!ids.length) return [];
  const rows = await db.execute<BulkProduct>(sql`
    select p.id, p.title, p.status, p.weight_grams as "weightGrams",
      (select url from product_images i where i.product_id = p.id order by i.position, i.id limit 1) as image,
      coalesce((select json_agg(json_build_object('id', v.id, 'title', array_to_string(v.option_values, ' / '), 'priceCents', v.price_cents, 'compareAtCents', v.compare_at_cents,
        'stock', greatest(v.stock, 0), 'trackStock', v.track_stock, 'sku', v.sku) order by v.position, v.id)
        from product_variants v where v.product_id = p.id), '[]'::json) as variants
    from products p where p.id in (${sql.join(ids.map(i => sql`${i}`), sql`, `)}) order by p.position, p.id desc`);
  return [...rows].map(r => ({ ...r, id: Number(r.id) }));
}

/** Collections for pickers, with a cover (collection image or first product photo). */
export async function collectionChoices() {
  const rows = await collectionsOverview();
  return rows.map(r => ({ id: r.id, title: r.title, depth: r.depth, path: r.path, image: r.imageUrl ?? r.photos[0] ?? null, total: r.total }));
}
export type CollectionChoice = Awaited<ReturnType<typeof collectionChoices>>[number];
