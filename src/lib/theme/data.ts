import 'server-only';
// Loads what each home section needs (products, collections, reviews) in a few batched queries.
import { and, desc, eq, gte } from 'drizzle-orm';
import { db, schema } from '@/lib/db';
import { collectionUrl, getCards, getCollectionTree, hasProducts, isSort, listProducts, soldOutLast, type CardProduct, type CollectionNode } from '@/lib/catalog';
import type { ImageRef, Section } from './schema';

export type Tile = { id: string; title: string; href: string; image: ImageRef | null };
export type Testimonial = { id: number; name: string; rating: number; title: string | null; body: string; verified: boolean; product: { title: string; handle: string; image: string | null } };
export type SectionData = { products?: CardProduct[]; tiles?: Tile[]; reviews?: Testimonial[] };

const descendants = (n: CollectionNode): number[] => [n.id, ...n.children.flatMap(descendants)];

async function carouselProducts(s: Section): Promise<CardProduct[]> {
  const st = s.settings;
  const limit = typeof st.limit === 'number' ? st.limit : 12;
  switch (st.source) {
    case 'manual': return soldOutLast(await getCards((st.productIds as number[]) ?? []));
    case 'collection': {
      const tree = await getCollectionTree();
      const node = typeof st.collectionId === 'number' ? tree.byId.get(st.collectionId) : undefined;
      if (!node) return [];
      const sort = isSort(node.defaultSort) ? node.defaultSort : 'user';
      return (await listProducts({ collectionIds: descendants(node), sort, orderCollectionId: node.id, perPage: limit })).items.slice(0, limit);
    }
    case 'sale': {
      const all = await listProducts({ sort: 'created-descending', perPage: 1000 });
      return all.items.filter(p => p.compareAtCents && p.available).slice(0, limit);
    }
    default: return (await listProducts({ sort: 'created-descending', perPage: limit })).items.slice(0, limit);
  }
}

async function gridTiles(s: Section): Promise<Tile[]> {
  const tree = await getCollectionTree();
  const nodes = s.blocks.map(b => ({ b, node: typeof b.settings.collectionId === 'number' ? tree.byId.get(b.settings.collectionId) : undefined }))
    .filter(x => x.node && hasProducts(x.node));
  const needCover = nodes.filter(x => !x.b.settings.image && !x.node!.imageUrl).map(x => [...x.node!.productIds][0]).filter(Boolean);
  const covers = new Map((await getCards(needCover)).map(c => [c.id, c.images[0]]));
  return Promise.all(nodes.map(async ({ b, node }) => {
    const n = node!;
    const first = covers.get([...n.productIds][0]);
    const image = (b.settings.image as ImageRef | null)
      ?? (n.imageUrl ? { url: n.imageUrl, width: null, height: null } : first ? { url: first.url, width: first.width, height: first.height } : null);
    return { id: b.id, title: (typeof b.settings.label === 'string' && b.settings.label.trim()) || n.title, href: await collectionUrl(n), image };
  }));
}

async function testimonials(s: Section): Promise<Testimonial[]> {
  const r = schema.reviews, p = schema.products;
  const min = Number(s.settings.minRating) || 4;
  const limit = typeof s.settings.limit === 'number' ? s.settings.limit : 8;
  const rows = await db.select({
    id: r.id, name: r.name, rating: r.rating, title: r.title, body: r.body, verified: r.verifiedPurchase,
    pTitle: p.title, handle: p.handle, productId: p.id,
  }).from(r).innerJoin(p, eq(p.id, r.productId))
    .where(and(eq(r.status, 'approved'), gte(r.rating, min), eq(p.status, 'active')))
    .orderBy(desc(r.verifiedPurchase), desc(r.createdAt)).limit(limit);
  const cards = new Map((await getCards([...new Set(rows.map(x => x.productId))])).map(c => [c.id, c]));
  return rows.map(x => ({
    id: x.id, name: x.name, rating: x.rating, title: x.title, body: x.body, verified: x.verified,
    product: { title: x.pTitle, handle: x.handle, image: cards.get(x.productId)?.images[0]?.url ?? null },
  }));
}

/** Data for every visible section, keyed by section id. */
export async function loadSectionData(sections: Section[]): Promise<Map<string, SectionData>> {
  const out = new Map<string, SectionData>();
  await Promise.all(sections.filter(s => s.visible).map(async s => {
    if (s.type === 'product-carousel') out.set(s.id, { products: await carouselProducts(s) });
    else if (s.type === 'collection-grid') out.set(s.id, { tiles: await gridTiles(s) });
    else if (s.type === 'testimonials') out.set(s.id, { reviews: await testimonials(s) });
  }));
  return out;
}
