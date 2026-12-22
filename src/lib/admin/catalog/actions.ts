'use server';
// Catalog admin actions used by the new Coleções / Produtos screens. Every action goes through adminAction (requireAdmin).
import { and, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db, schema } from '@/lib/db';
import { queueBackInStock } from '@/lib/stock-alerts';
import { adminAction, fail } from '../action';
import { sanitizeHtml } from '../sanitize';
import { deleteStoredFileIfUnused } from '../storage';
import { isSafeLink } from '@/lib/theme/schema';
import { slugify } from '../format';
import { normalizeSort } from './sort';

const c = schema.collections;
const pc = schema.productCollections;
const imageUrl = z.string().max(1000).refine(u => (u.startsWith('/') && !u.startsWith('//') && !u.includes('..')) || /^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\//i.test(u), 'Imagem inválida.');
const id = z.number().int().positive();
const ids = z.array(id).max(5000);

const collectionSchema = z.object({
  id: id.optional(),
  title: z.string().trim().min(1, 'Dê um nome para a coleção.').max(120, 'Nome muito longo (máx. 120 letras).'),
  handle: z.string().trim().toLowerCase().max(120),
  descriptionHtml: z.string().max(50_000),
  parentId: id.nullable(),
  imageUrl: imageUrl.nullable(),
  bannerUrl: imageUrl.nullable(),
  bannerMobileUrl: imageUrl.nullable(),
  bannerLink: z.string().trim().max(500).refine(isSafeLink, 'O link do banner precisa começar com / ou https://').nullable(),
  seoTitle: z.string().trim().max(200).nullable(),
  seoDescription: z.string().trim().max(500).nullable(),
  sort: z.string().max(40),
  isVisible: z.boolean(),
  productIds: ids,
});
export type CollectionPayload = z.infer<typeof collectionSchema>;

async function descendants(cid: number): Promise<number[]> {
  const rows = await db.execute<{ id: number }>(sql`
    with recursive t as (select id from collections where parent_id = ${cid} union all select c.id from collections c join t on c.parent_id = t.id)
    select id from t`);
  return [...rows].map(r => Number(r.id));
}

/** Creates or updates a collection together with its products (in manual order). Returns the id. */
export async function saveCollectionAction(input: CollectionPayload) {
  return adminAction<number>(async () => {
    const d = collectionSchema.parse(input);
    const handle = d.handle || slugify(d.title);
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(handle)) fail('O endereço só pode ter letras minúsculas, números e hífens.');
    if (d.parentId) {
      if (d.id && (d.parentId === d.id || (await descendants(d.id)).includes(d.parentId))) fail('Uma coleção não pode ficar dentro dela mesma.');
      const [parent] = await db.select({ id: c.id }).from(c).where(eq(c.id, d.parentId));
      if (!parent) fail('A coleção mãe não existe mais. Recarregue a página.');
    }
    const productIds = [...new Set(d.productIds)];
    const valid = new Set(productIds.length ? (await db.select({ id: schema.products.id }).from(schema.products).where(inArray(schema.products.id, productIds))).map(r => r.id) : []);
    const values = {
      title: d.title, handle, descriptionHtml: sanitizeHtml(d.descriptionHtml) || null, parentId: d.parentId, imageUrl: d.imageUrl,
      bannerUrl: d.bannerUrl, bannerMobileUrl: d.bannerMobileUrl, bannerLink: d.bannerLink || null,
      seoTitle: d.seoTitle || null, seoDescription: d.seoDescription || null, defaultSort: normalizeSort(d.sort), isVisible: d.isVisible, updatedAt: new Date(),
    };
    let oldImages: (string | null)[] = [];
    const savedId = await db.transaction(async tx => {
      let cid = d.id;
      if (cid) {
        const [old] = await tx.select({ imageUrl: c.imageUrl, bannerUrl: c.bannerUrl, bannerMobileUrl: c.bannerMobileUrl }).from(c).where(eq(c.id, cid));
        if (!old) fail('Coleção não encontrada. Ela pode ter sido excluída.');
        oldImages = [old.imageUrl, old.bannerUrl, old.bannerMobileUrl];
        await tx.update(c).set(values).where(eq(c.id, cid));
      } else {
        const [{ max }] = await tx.select({ max: sql<number>`coalesce(max(position), -1)::int` }).from(c);
        const [row] = await tx.insert(c).values({ ...values, position: max + 1 }).returning({ id: c.id });
        cid = row.id;
      }
      await tx.delete(pc).where(eq(pc.collectionId, cid));
      const rows = productIds.filter(p => valid.has(p)).map((productId, position) => ({ productId, collectionId: cid!, position }));
      if (rows.length) await tx.insert(pc).values(rows);
      return cid;
    });
    const kept = [d.imageUrl, d.bannerUrl, d.bannerMobileUrl];
    for (const url of new Set(oldImages)) if (url && !kept.includes(url)) await deleteStoredFileIfUnused(url);
    return savedId;
  }, { message: input.id ? 'Coleção salva!' : 'Coleção criada!' });
}

/**
 * Saves the whole collection tree after a drag: `items` in display order (parents before children).
 * Positions become the index; parents must come before their children (no cycles possible).
 */
export async function reorderCollectionsAction(items: { id: number; parentId: number | null }[]) {
  return adminAction(async () => {
    const list = z.array(z.object({ id, parentId: id.nullable() })).max(2000).parse(items);
    const all = await db.select({ id: c.id }).from(c);
    if (list.length !== all.length || new Set(list.map(i => i.id)).size !== list.length || !all.every(a => list.some(i => i.id === a.id)))
      fail('A lista de coleções mudou. Recarregue a página e tente de novo.');
    const seen = new Set<number>();
    for (const it of list) {
      if (it.parentId != null && !seen.has(it.parentId)) fail('Ordem inválida. Recarregue a página.');
      seen.add(it.id);
    }
    await db.transaction(async tx => {
      for (const [position, it] of list.entries()) await tx.update(c).set({ parentId: it.parentId, position }).where(eq(c.id, it.id));
    });
  }, { message: 'Ordem das coleções salva.' });
}

/** Quick edit from the products list: price / compare-at / stock of some variants of one product. */
export async function quickEditVariantsAction(productId: number, updates: { variantId: number; priceCents?: number; compareAtCents?: number | null; stock?: number }[]) {
  return adminAction(async () => {
    const pid = id.parse(productId);
    const cents = z.number().int().min(0).max(100_000_00);
    const list = z.array(z.object({
      variantId: id, priceCents: cents.optional(), compareAtCents: cents.nullable().optional(),
      stock: z.number().int().min(0, 'Estoque não pode ser negativo.').max(1_000_000).optional(),
    })).min(1).max(300).parse(updates);
    const own = await db.select({ id: schema.productVariants.id, priceCents: schema.productVariants.priceCents, compareAtCents: schema.productVariants.compareAtCents })
      .from(schema.productVariants).where(eq(schema.productVariants.productId, pid));
    for (const u of list) {
      const v = own.find(o => o.id === u.variantId);
      if (!v) fail('Variante não encontrada. Recarregue a página.');
      const price = u.priceCents ?? v.priceCents;
      const compare = u.compareAtCents === undefined ? v.compareAtCents : u.compareAtCents;
      if (compare != null && compare > 0 && compare <= price) fail('O "preço de" (riscado) precisa ser maior que o preço de venda, ou fique vazio.');
    }
    await db.transaction(async tx => {
      for (const u of list) {
        const set: Partial<typeof schema.productVariants.$inferInsert> = {};
        if (u.priceCents !== undefined) set.priceCents = u.priceCents;
        if (u.compareAtCents !== undefined) set.compareAtCents = u.compareAtCents || null;
        if (u.stock !== undefined) set.stock = u.stock;
        if (Object.keys(set).length) await tx.update(schema.productVariants).set(set).where(and(eq(schema.productVariants.id, u.variantId), eq(schema.productVariants.productId, pid)));
      }
      await tx.update(schema.products).set({ updatedAt: new Date() }).where(eq(schema.products.id, pid));
    });
    queueBackInStock();
  }, { message: 'Produto atualizado.' });
}

/** Bulk: adds products to the end of a collection (keeps the ones already there). */
export async function addProductsToCollectionAction(productIds: number[], collectionId: number) {
  return adminAction(async () => {
    const list = z.array(id).min(1, 'Selecione pelo menos um produto.').max(500).parse(productIds);
    const cid = id.parse(collectionId);
    const [col] = await db.select({ id: c.id }).from(c).where(eq(c.id, cid));
    if (!col) fail('Coleção não encontrada.');
    await db.transaction(async tx => {
      const current = (await tx.select({ productId: pc.productId }).from(pc).where(eq(pc.collectionId, cid))).map(r => r.productId);
      const [{ max }] = await tx.select({ max: sql<number>`coalesce(max(position), -1)::int` }).from(pc).where(eq(pc.collectionId, cid));
      const valid = (await tx.select({ id: schema.products.id }).from(schema.products).where(inArray(schema.products.id, list))).map(r => r.id);
      const add = list.filter(p => valid.includes(p) && !current.includes(p));
      if (add.length) await tx.insert(pc).values(add.map((productId, i) => ({ productId, collectionId: cid, position: max + 1 + i })));
    });
  }, { message: 'Produtos adicionados à coleção.' });
}

export async function removeProductsFromCollectionAction(productIds: number[], collectionId: number) {
  return adminAction(async () => {
    const list = z.array(id).min(1, 'Selecione pelo menos um produto.').max(500).parse(productIds);
    await db.delete(pc).where(and(eq(pc.collectionId, id.parse(collectionId)), inArray(pc.productId, list)));
  }, { message: 'Produtos removidos da coleção.' });
}
