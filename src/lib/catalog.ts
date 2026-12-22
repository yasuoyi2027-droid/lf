import 'server-only';
// Storefront read model. Every query only returns products with status 'active' and batches related rows with inArray (no N+1).
import { cache } from 'react';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { db, schema } from '@/lib/db';
import { getSettings, type MenuItem } from '@/lib/settings';
import { discountPercent } from '@/lib/money';
import { compareSizes, isColorOption, isSizeOption, normColor, normSize } from '@/lib/colors';
import { getRatings, type Rating } from '@/lib/reviews';
import { parseSizeTable, type SizeTable } from '@/lib/sizes';
import { parseVideo, type ProductVideo } from '@/lib/video';

const { products, productImages, productOptions, productVariants, productCollections, collections } = schema;

export type Img = { url: string; alt: string; width: number; height: number };

/** Everything a product card (and the listing filters) needs. */
export type CardProduct = {
  id: number;
  handle: string;
  title: string;
  images: Img[]; // first 2
  priceCents: number;
  compareAtCents: number | null;
  discount: number;
  colors: string[]; // raw "Cor" values, in option order
  sizes: string[];
  available: boolean;
  rating: Rating | null;
  position: number;
  tags: string[];
};

export type Variant = {
  id: number;
  optionValues: string[];
  priceCents: number;
  compareAtCents: number | null;
  stock: number;
  available: boolean;
  maxStock: number;
  imagePosition: number | null;
};

export type ProductDetail = {
  id: number;
  handle: string;
  title: string;
  descriptionHtml: string;
  seoTitle: string | null;
  seoDescription: string | null;
  tags: string[];
  /** "Marca" from the product editor (Google's brand); empty = the store name */
  vendor: string | null;
  images: Img[];
  options: { name: string; values: string[] }[];
  variants: Variant[];
  collections: { id: number; handle: string; title: string; parentId: number | null }[];
  /** measures read from the table in the description */
  sizeTable: SizeTable | null;
  video: ProductVideo | null;
  lookIds: number[];
};

export const SORTS = [
  ['price-ascending', 'Preço: menor ao maior'],
  ['price-descending', 'Preço: maior ao menor'],
  ['alpha-ascending', 'A - Z'],
  ['alpha-descending', 'Z - A'],
  ['created-descending', 'Mais novo ao mais antigo'],
  ['created-ascending', 'Mais antigo ao mais novo'],
  ['best-selling', 'Mais vendidos'],
  ['user', 'Destaque'],
] as const;
export type Sort = (typeof SORTS)[number][0];
export const isSort = (s: unknown): s is Sort => SORTS.some(([k]) => k === s);

const ACCENTS = 'áàâãäéèêëíìîïóòôõöúùûüçñ';
const PLAIN = 'aaaaaeeeeiiiiooooouuuucn';
/** lower case without accents, same mapping as the SQL translate() above */
const fold = (s: string) => s.toLowerCase().replace(/[áàâãäéèêëíìîïóòôõöúùûüçñ]/g, c => PLAIN[ACCENTS.indexOf(c)]).trim();

const variantAvailable = (v: { stock: number; trackStock: boolean }) => !v.trackStock || v.stock > 0;

/* ---------------- cards ---------------- */

async function loadCards(ids: number[]): Promise<Map<number, CardProduct>> {
  const out = new Map<number, CardProduct>();
  if (!ids.length) return out;
  const [rows, imgs, opts, vars, ratings] = await Promise.all([
    db.select({ id: products.id, handle: products.handle, title: products.title, position: products.position, tags: products.tags })
      .from(products).where(and(inArray(products.id, ids), eq(products.status, 'active'))),
    db.select({ productId: productImages.productId, url: productImages.url, alt: productImages.alt, width: productImages.width, height: productImages.height })
      .from(productImages).where(inArray(productImages.productId, ids)).orderBy(asc(productImages.productId), asc(productImages.position)),
    db.select().from(productOptions).where(inArray(productOptions.productId, ids)).orderBy(asc(productOptions.position)),
    db.select().from(productVariants).where(inArray(productVariants.productId, ids)).orderBy(asc(productVariants.position)),
    getRatings(ids),
  ]);
  for (const r of rows) {
    const vs = vars.filter(v => v.productId === r.id);
    if (!vs.length) continue;
    const cheapest = vs.reduce((a, b) => (b.priceCents < a.priceCents ? b : a));
    const os = opts.filter(o => o.productId === r.id);
    const color = os.find(o => isColorOption(o.name));
    const size = os.find(o => isSizeOption(o.name));
    out.set(r.id, {
      id: r.id, handle: r.handle, title: r.title, position: r.position, tags: r.tags,
      images: imgs.filter(i => i.productId === r.id).slice(0, 2).map(toImg(r.title)),
      priceCents: cheapest.priceCents,
      compareAtCents: cheapest.compareAtCents && cheapest.compareAtCents > cheapest.priceCents ? cheapest.compareAtCents : null,
      discount: discountPercent(cheapest.priceCents, cheapest.compareAtCents),
      colors: color?.values ?? [],
      sizes: size?.values ?? [],
      available: vs.some(variantAvailable),
      rating: ratings.get(r.id) ?? null,
    });
  }
  return out;
}

const toImg = (title: string) => (i: { url: string; alt: string | null; width: number | null; height: number | null }): Img => ({
  url: i.url, alt: i.alt || title, width: i.width || 1024, height: i.height || 1366,
});

/** Sold-out products last; the order inside each group is kept. */
export const soldOutLast = <T extends { available: boolean }>(list: T[]): T[] => [...list.filter(c => c.available), ...list.filter(c => !c.available)];

/** Cards in the given order (missing/inactive products are skipped). */
export async function getCards(ids: number[]): Promise<CardProduct[]> {
  const map = await loadCards(ids);
  return ids.map(id => map.get(id)).filter((x): x is CardProduct => !!x);
}

/* ---------------- collections ---------------- */

export type CollectionNode = {
  id: number; handle: string; title: string; parentId: number | null; descriptionHtml: string | null;
  seoTitle: string | null; seoDescription: string | null; defaultSort: string; imageUrl: string | null; bannerUrl: string | null; bannerMobileUrl: string | null; bannerLink: string | null;
  position: number; children: CollectionNode[];
  /** active products of this collection and all descendants */
  productIds: Set<number>;
};

/** Visible collections as a tree, with the active products of each subtree. Cached per request. */
export const getCollectionTree = cache(async () => {
  const [cols, links] = await Promise.all([
    db.select().from(collections).where(eq(collections.isVisible, true)).orderBy(asc(collections.position), asc(collections.id)),
    db.select({ collectionId: productCollections.collectionId, productId: productCollections.productId })
      .from(productCollections).innerJoin(products, eq(products.id, productCollections.productId)).where(eq(products.status, 'active')),
  ]);
  const byId = new Map<number, CollectionNode>();
  for (const c of cols) {
    byId.set(c.id, {
      id: c.id, handle: c.handle, title: c.title.replace(/\s+/g, ' ').trim(), parentId: c.parentId, descriptionHtml: c.descriptionHtml,
      seoTitle: c.seoTitle, seoDescription: c.seoDescription, defaultSort: c.defaultSort === 'manual' ? 'user' : c.defaultSort, imageUrl: c.imageUrl, bannerUrl: c.bannerUrl, bannerMobileUrl: c.bannerMobileUrl, bannerLink: c.bannerLink, position: c.position, // old admin saved 'manual'
      children: [], productIds: new Set(),
    });
  }
  for (const l of links) byId.get(l.collectionId)?.productIds.add(l.productId);
  const roots: CollectionNode[] = [];
  for (const c of byId.values()) {
    const parent = c.parentId != null ? byId.get(c.parentId) : undefined;
    if (parent) parent.children.push(c); else if (c.parentId == null) roots.push(c);
  }
  const fill = (n: CollectionNode, seen = new Set<number>()): Set<number> => {
    if (seen.has(n.id)) return n.productIds;
    seen.add(n.id);
    for (const ch of n.children) fill(ch, seen).forEach(id => n.productIds.add(id));
    return n.productIds;
  };
  roots.forEach(r => fill(r));
  const byHandle = new Map([...byId.values()].map(c => [c.handle, c]));
  return { roots, byId, byHandle };
});

export const hasProducts = (c: CollectionNode) => c.productIds.size > 0;

export async function getCollectionByHandle(handle: string) {
  const t = await getCollectionTree();
  return t.byHandle.get(handle) ?? null;
}

export async function collectionPath(c: CollectionNode): Promise<CollectionNode[]> {
  const t = await getCollectionTree();
  const path: CollectionNode[] = [];
  let cur: CollectionNode | undefined = c;
  while (cur && path.length < 6) { path.unshift(cur); cur = cur.parentId != null ? t.byId.get(cur.parentId) : undefined; }
  return path;
}

export async function collectionUrl(c: CollectionNode) {
  return '/' + (await collectionPath(c)).map(x => x.handle).join('/') + '/';
}

/* ---------------- menus ---------------- */

export type NavItem = { title: string; href: string; children: NavItem[] };

const pathOf = (url: string) => {
  // links to other sites (Instagram, blog, WhatsApp…) stay as they are; only our own paths get the trailing slash
  if (/^(https?:\/\/|mailto:|tel:)/i.test(url.trim())) return url.trim();
  try {
    const u = new URL(url, 'http://local');
    return u.pathname.endsWith('/') ? u.pathname + u.search : u.pathname + '/' + u.search;
  } catch { return url; }
};

/**
 * Drops menu links to collections that (with all their descendants) have no active products, recursively.
 * Links that are not collections (home, /produtos/, /contato/, pages) are kept; hidden pages are dropped.
 */
export async function filterMenu(items: MenuItem[]): Promise<NavItem[]> {
  const [{ byHandle }, hiddenPages] = await Promise.all([
    getCollectionTree(),
    db.select({ handle: schema.pages.handle }).from(schema.pages).where(eq(schema.pages.isVisible, false)),
  ]);
  const hidden = new Set(hiddenPages.map(p => p.handle));
  // collections that exist but are hidden (is_visible=false) are not in the tree; look them up to drop their links too
  const allCols = new Set((await db.select({ handle: collections.handle }).from(collections)).map(c => c.handle));
  const walk = (list: MenuItem[]): NavItem[] => list.flatMap(m => {
    const href = pathOf(m.url || '/');
    const seg = href.split('?')[0].split('/').filter(Boolean).pop();
    const children = walk(m.children || []);
    if (seg && href.startsWith('/') && href !== '/produtos/') {
      const col = byHandle.get(seg);
      if (col && !hasProducts(col)) return [];
      if (!col && allCols.has(seg)) return [];
      if (!col && hidden.has(seg)) return [];
    }
    return [{ title: m.title, href, children }];
  });
  return walk(items);
}

export const getVisibleMenu = cache(async () => filterMenu((await getSettings())['menu.header']));
export const getFooterMenu = cache(async () => {
  const f = (await getSettings())['menu.footer'];
  return { title: f.title, items: await filterMenu(f.items) };
});

/* ---------------- listing ---------------- */

export type ListParams = {
  collectionIds?: number[];
  /** only these products (offer pages) */
  productIds?: number[];
  q?: string;
  colors?: string[];
  sizes?: string[];
  priceMin?: number | null; // cents
  priceMax?: number | null;
  sort?: Sort;
  page?: number;
  perPage?: number;
  /** collection used for the "user" (Destaque) order */
  orderCollectionId?: number;
};

export type Facets = { colors: [string, number][]; sizes: [string, number][]; minCents: number; maxCents: number };

export async function listProducts(p: ListParams) {
  const perPage = p.perPage ?? 12;
  const page = Math.max(1, Math.min(p.page ?? 1, 50));
  const conds = [eq(products.status, 'active')];
  if (p.collectionIds) {
    if (!p.collectionIds.length) return { items: [], total: 0, facets: emptyFacets(), hasMore: false, page };
    conds.push(inArray(products.id, db.select({ id: productCollections.productId }).from(productCollections).where(inArray(productCollections.collectionId, p.collectionIds))));
  }
  if (p.productIds) {
    if (!p.productIds.length) return { items: [], total: 0, facets: emptyFacets(), hasMore: false, page };
    conds.push(inArray(products.id, p.productIds));
  }
  // search: every word must appear in the title or the tags, ignoring accents and case ("calca jeans" finds "CALÇA JEANS ...")
  const words = fold(p.q ?? '').split(/\s+/).filter(w => w.length > 0).slice(0, 8);
  for (const w of words) {
    const like = `%${w.replace(/[%_\\]/g, m => '\\' + m)}%`;
    conds.push(sql`translate(lower(${products.title} || ' ' || array_to_string(${products.tags}, ' ')), ${ACCENTS + ACCENTS.toUpperCase()}, ${PLAIN + PLAIN}) like ${like}`);
  }
  const base = await db.select({ id: products.id }).from(products).where(and(...conds)).orderBy(asc(products.position), asc(products.id));
  const cards = await getCards(base.map(r => r.id));
  const facets = buildFacets(cards);

  const colors = new Set((p.colors ?? []).map(c => normColor(c)).filter(Boolean));
  const sizes = new Set((p.sizes ?? []).map(normSize));
  let list = cards.filter(c => {
    if (colors.size && !c.colors.some(v => colors.has(normColor(v)))) return false;
    if (sizes.size && !c.sizes.some(v => sizes.has(normSize(v)))) return false;
    if (p.priceMin != null && c.priceCents < p.priceMin) return false;
    if (p.priceMax != null && c.priceCents > p.priceMax) return false;
    return true;
  });
  list = await sortCards(list, p.sort ?? 'created-descending', p.orderCollectionId);
  // search in the default order: products whose name has the words first (the rest matched only by a tag)
  if (words.length && (p.sort ?? 'created-descending') === 'created-descending') {
    const inTitle = (c: CardProduct) => words.every(w => fold(c.title).includes(w));
    list = [...list.filter(inTitle), ...list.filter(c => !inTitle(c))];
  }
  // sold-out products go to the end of every listing (stable, so the chosen order is kept inside each group)
  list = soldOutLast(list);
  return { items: list.slice(0, page * perPage), total: list.length, facets, hasMore: list.length > page * perPage, page };
}

const emptyFacets = (): Facets => ({ colors: [], sizes: [], minCents: 0, maxCents: 0 });

function buildFacets(cards: CardProduct[]): Facets {
  const cm = new Map<string, number>(), sm = new Map<string, number>();
  for (const c of cards) {
    new Set(c.colors.map(normColor).filter((x): x is string => !!x)).forEach(v => cm.set(v, (cm.get(v) || 0) + 1));
    new Set(c.sizes.map(normSize)).forEach(v => sm.set(v, (sm.get(v) || 0) + 1));
  }
  const prices = cards.map(c => c.priceCents);
  return {
    colors: [...cm.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt')), // most common first (only 8 show at first)
    sizes: [...sm.entries()].sort((a, b) => compareSizes(a[0], b[0])),
    minCents: prices.length ? Math.min(...prices) : 0,
    maxCents: prices.length ? Math.max(...prices) : 0,
  };
}

async function sortCards(list: CardProduct[], sort: Sort, collectionId?: number): Promise<CardProduct[]> {
  const out = [...list];
  const byPos = (a: CardProduct, b: CardProduct) => a.position - b.position || a.id - b.id;
  switch (sort) {
    case 'price-ascending': return out.sort((a, b) => a.priceCents - b.priceCents || byPos(a, b));
    case 'price-descending': return out.sort((a, b) => b.priceCents - a.priceCents || byPos(a, b));
    case 'alpha-ascending': return out.sort((a, b) => a.title.localeCompare(b.title, 'pt'));
    case 'alpha-descending': return out.sort((a, b) => b.title.localeCompare(a.title, 'pt'));
    case 'created-ascending': return out.sort((a, b) => byPos(b, a));
    case 'best-selling': {
      if (!out.length) return out;
      const rows = await db.select({ productId: schema.orderItems.productId, qty: sql<number>`sum(${schema.orderItems.quantity})::int` })
        .from(schema.orderItems).innerJoin(schema.orders, eq(schema.orders.id, schema.orderItems.orderId))
        .where(and(inArray(schema.orderItems.productId, out.map(c => c.id)), inArray(schema.orders.status, ['paid', 'processing', 'shipped', 'delivered'])))
        .groupBy(schema.orderItems.productId);
      const sold = new Map(rows.map(r => [r.productId, Number(r.qty)]));
      return out.sort((a, b) => (sold.get(b.id) || 0) - (sold.get(a.id) || 0) || byPos(a, b));
    }
    case 'user': {
      if (!collectionId) return out.sort(byPos);
      const rows = await db.select({ productId: productCollections.productId, position: productCollections.position })
        .from(productCollections).where(eq(productCollections.collectionId, collectionId));
      const pos = new Map(rows.map(r => [r.productId, r.position]));
      return out.sort((a, b) => (pos.get(a.id) ?? 1e9) - (pos.get(b.id) ?? 1e9) || byPos(a, b));
    }
    default: return out.sort(byPos);
  }
}

/* ---------------- product ---------------- */

async function loadDetails(where: ReturnType<typeof eq>): Promise<ProductDetail | null> {
  const [p] = await db.select().from(products).where(and(where, eq(products.status, 'active'))).limit(1);
  if (!p) return null;
  const [imgs, opts, vars, cols] = await Promise.all([
    db.select().from(productImages).where(eq(productImages.productId, p.id)).orderBy(asc(productImages.position)),
    db.select().from(productOptions).where(eq(productOptions.productId, p.id)).orderBy(asc(productOptions.position)),
    db.select().from(productVariants).where(eq(productVariants.productId, p.id)).orderBy(asc(productVariants.position), asc(productVariants.id)),
    db.select({ id: collections.id, handle: collections.handle, title: collections.title, parentId: collections.parentId })
      .from(productCollections).innerJoin(collections, eq(collections.id, productCollections.collectionId))
      .where(and(eq(productCollections.productId, p.id), eq(collections.isVisible, true))),
  ]);
  if (!vars.length) return null;
  return {
    id: p.id, handle: p.handle, title: p.title, descriptionHtml: p.descriptionHtml || '', seoTitle: p.seoTitle, seoDescription: p.seoDescription, tags: p.tags, vendor: p.vendor,
    images: imgs.map(toImg(p.title)),
    options: opts.map(o => ({ name: o.name, values: isSizeOption(o.name) ? [...o.values].sort(compareSizes) : o.values })),
    variants: vars.map(v => ({
      id: v.id, optionValues: v.optionValues, priceCents: v.priceCents,
      compareAtCents: v.compareAtCents && v.compareAtCents > v.priceCents ? v.compareAtCents : null,
      stock: v.stock, available: variantAvailable(v), maxStock: v.trackStock ? Math.max(0, v.stock) : 99, imagePosition: v.imagePosition,
    })),
    collections: cols.map(c => ({ ...c, title: c.title.replace(/\s+/g, ' ').trim() })),
    sizeTable: parseSizeTable(p.descriptionHtml || ''), video: parseVideo(p.videoUrl), lookIds: p.lookIds,
  };
}

export const getProductByHandle = cache(async (handle: string) => loadDetails(eq(products.handle, handle)));

/** Breadcrumb trail of the product's deepest visible collection. */
export async function productTrail(p: ProductDetail): Promise<{ title: string; href: string }[]> {
  const t = await getCollectionTree();
  const nodes = p.collections.map(c => t.byId.get(c.id)).filter((c): c is CollectionNode => !!c);
  const child = nodes.find(c => c.parentId != null) ?? nodes.find(c => c.children.length) ?? null;
  if (!child) return [];
  const path = await collectionPath(child);
  return path.map((c, i) => ({ title: c.title, href: '/' + path.slice(0, i + 1).map(x => x.handle).join('/') + '/' }));
}

/** "Produtos relacionados": same (deepest) collection. */
export async function getRelated(p: ProductDetail, limit = 8): Promise<CardProduct[]> {
  const t = await getCollectionTree();
  const nodes = p.collections.map(c => t.byId.get(c.id)).filter((c): c is CollectionNode => !!c);
  const leaf = nodes.find(c => c.parentId != null) ?? nodes[0];
  if (!leaf) return [];
  const ids = [...leaf.productIds].filter(id => id !== p.id);
  return soldOutLast((await getCards(ids)).sort((a, b) => a.position - b.position)).slice(0, limit);
}

/** "Para comprar com esse produto": products from other sub-collections (complements), in catalog order. */
export async function getComplements(p: ProductDetail, limit = 8): Promise<CardProduct[]> {
  const t = await getCollectionTree();
  const mineSubs = p.collections.map(c => t.byId.get(c.id)).filter((c): c is CollectionNode => !!c && c.parentId != null);
  const exclude = new Set<number>([p.id]);
  mineSubs.forEach(c => c.productIds.forEach(id => exclude.add(id)));
  const rows = await db.select({ id: products.id }).from(products).where(eq(products.status, 'active')).orderBy(asc(products.position));
  const ids = rows.map(r => r.id).filter(id => !exclude.has(id)).slice(0, limit * 3);
  return soldOutLast(await getCards(ids)).slice(0, limit);
}

const TOP = /^(blusa|top|regata|colete|corset|camisa|cropped|croped|body|jaqueta)\b/i, BOTTOM = /^(cal[çc]a|short|saia|bermuda)/i;

/** "Compre o look": the pieces chosen in the product editor. Without a choice, a loose top gets a bottom and the reverse; sets get nothing. */
export async function getLook(p: ProductDetail): Promise<ProductDetail[]> {
  let ids = p.lookIds.filter(id => id !== p.id);
  if (!ids.length) {
    const want = TOP.test(p.title.trim()) ? BOTTOM : BOTTOM.test(p.title.trim()) ? TOP : null;
    if (!want) return [];
    const rows = await db.select({ id: products.id, title: products.title }).from(products).where(eq(products.status, 'active')).orderBy(asc(products.position));
    ids = rows.filter(r => r.id !== p.id && want.test(r.title.trim())).map(r => r.id).slice(0, 6);
    const [first] = (await getCards(ids)).filter(c => c.available);
    ids = first ? [first.id] : [];
  }
  const list = await Promise.all(ids.slice(0, 4).map(id => loadDetails(eq(products.id, id))));
  return list.filter((x): x is ProductDetail => !!x && x.variants.some(v => v.available));
}

/* ---------------- home / content ---------------- */

export async function getBanners() {
  const rows = await db.select().from(schema.banners).where(eq(schema.banners.isActive, true)).orderBy(asc(schema.banners.position), asc(schema.banners.id));
  const map = (b: typeof rows[number]) => ({ id: b.id, url: b.imageUrl, link: b.link || null, alt: b.alt || '', width: b.width || (b.device === 'mobile' ? 1024 : 1580), height: b.height || (b.device === 'mobile' ? 1280 : 450) });
  return { desktop: rows.filter(b => b.device === 'desktop').map(map), mobile: rows.filter(b => b.device === 'mobile').map(map) };
}
export type Banner = Awaited<ReturnType<typeof getBanners>>['desktop'][number];

export async function getHomeSections() {
  const secs = await db.select().from(schema.homeSections).where(eq(schema.homeSections.isVisible, true)).orderBy(asc(schema.homeSections.position), asc(schema.homeSections.id));
  const cards = await loadCards([...new Set(secs.flatMap(s => s.productIds))]);
  return secs.map(s => ({ id: s.id, title: s.title, products: soldOutLast(s.productIds.map(id => cards.get(id)).filter((x): x is CardProduct => !!x)) }))
    .filter(s => s.products.length);
}

export const getPage = cache(async (handle: string) => {
  const [p] = await db.select().from(schema.pages).where(and(eq(schema.pages.handle, handle), eq(schema.pages.isVisible, true))).limit(1);
  return p ?? null;
});

/* ---------------- search suggestions / sitemap ---------------- */

export async function suggest(q: string, limit = 6) {
  const all = await listProducts({ q, perPage: 600, page: 1 });
  // products whose NAME has the words come before those found only by a tag
  const words = fold(q).split(/\s+/).filter(Boolean);
  const inTitle = (t: string) => words.every(w => fold(t).includes(w));
  const items = [...all.items.filter(c => inTitle(c.title)), ...all.items.filter(c => !inTitle(c.title))].slice(0, limit);
  return { total: all.total, items: items.map(c => ({ handle: c.handle, title: c.title, image: c.images[0]?.url ?? null, priceCents: c.priceCents, compareAtCents: c.compareAtCents })) };
}

export async function sitemapData() {
  const [prods, t, pages] = await Promise.all([
    db.select({ handle: products.handle, updatedAt: products.updatedAt }).from(products).where(eq(products.status, 'active')),
    getCollectionTree(),
    db.select({ handle: schema.pages.handle, updatedAt: schema.pages.updatedAt }).from(schema.pages).where(eq(schema.pages.isVisible, true)),
  ]);
  const cols = await Promise.all([...t.byId.values()].filter(hasProducts).map(async c => ({ url: await collectionUrl(c) })));
  return { products: prods, collections: cols, pages };
}

/** SEO titles imported from the old store often already end with the store name: avoid "X | Loja | Loja". */
export async function seoTitle(title: string | null | undefined, fallback: string): Promise<string | { absolute: string }> {
  const t = (title || '').trim();
  if (!t) return fallback;
  const name = (await getSettings()).store.name;
  return name && t.toLowerCase().includes(name.toLowerCase()) ? { absolute: t } : t;
}

/**
 * Internal links set by hand in the theme (banners, buttons) can point to a product that was removed or deactivated,
 * or to a collection that no longer exists: those would open a 404. Returns a function that maps each such dead link to
 * a safe page (the product list); every other link (external, pages, /produtos/?..., anchors) is returned unchanged.
 */
export async function linkFixer(links: string[]): Promise<(link: string) => string> {
  const prodHandles = new Set<string>(), colHandles = new Set<string>();
  const parse = (link: string) => {
    if (!link.startsWith('/') || link.startsWith('//')) return null;
    const segs = link.split(/[?#]/)[0].split('/').filter(Boolean).map(x => { try { return decodeURIComponent(x).toLowerCase(); } catch { return x.toLowerCase(); } });
    if (segs[0] === 'produtos' && segs.length === 2) return { kind: 'product' as const, handle: segs[1] };
    if (segs.length >= 1 && !['produtos', 'busca', 'contato', 'rastreio', 'conta', 'checkout', 'pedido', 'avaliar', 'admin', 'api'].includes(segs[0])) return { kind: 'other' as const, handle: segs[segs.length - 1] };
    return null;
  };
  for (const l of links) { const x = parse(l); if (x?.kind === 'product') prodHandles.add(x.handle); else if (x) colHandles.add(x.handle); }
  if (!prodHandles.size && !colHandles.size) return l => l;
  const [prods, tree, pages] = await Promise.all([
    prodHandles.size ? db.select({ handle: products.handle }).from(products).where(and(inArray(products.handle, [...prodHandles]), eq(products.status, 'active'))) : [],
    getCollectionTree(),
    colHandles.size ? db.select({ handle: schema.pages.handle }).from(schema.pages).where(and(inArray(schema.pages.handle, [...colHandles]), eq(schema.pages.isVisible, true))) : [],
  ]);
  const okProd = new Set(prods.map(p => p.handle));
  const okPage = new Set(pages.map(p => p.handle));
  return (link: string) => {
    const x = parse(link);
    if (!x) return link;
    if (x.kind === 'product') return okProd.has(x.handle) ? link : '/produtos/';
    const col = tree.byHandle.get(x.handle);
    return (col && hasProducts(col)) || okPage.has(x.handle) ? link : '/produtos/';
  };
}
