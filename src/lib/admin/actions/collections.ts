'use server';
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db, schema } from '@/lib/db';
import { adminAction, fail } from '../action';
import { sanitizeHtml } from '../sanitize';
import { deleteStoredFileIfUnused } from '../storage';
import { slugify } from '../format';

const c = schema.collections;
const imageUrl = z.string().max(1000).refine(u => (u.startsWith('/') && !u.startsWith('//') && !u.includes('..')) || /^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\//i.test(u), 'Imagem inválida.');

const collectionSchema = z.object({
  id: z.number().int().positive().optional(),
  title: z.string().trim().min(1, 'Informe o nome da coleção.').max(120),
  handle: z.string().trim().toLowerCase().max(120),
  descriptionHtml: z.string().max(50_000),
  parentId: z.number().int().positive().nullable(),
  imageUrl: imageUrl.nullable(),
  seoTitle: z.string().trim().max(200).nullable(),
  seoDescription: z.string().trim().max(500).nullable(),
  defaultSort: z.enum(['created-descending', 'manual', 'price-ascending', 'price-descending', 'alpha-ascending', 'alpha-descending', 'best-selling']),
  isVisible: z.boolean(),
});
export type CollectionInput = z.infer<typeof collectionSchema>;

async function descendants(id: number): Promise<number[]> {
  const rows = await db.execute<{ id: number }>(sql`
    with recursive t as (select id from collections where parent_id = ${id} union all select c.id from collections c join t on c.parent_id = t.id)
    select id from t`);
  return [...rows].map(r => Number(r.id));
}

export async function saveCollectionAction(input: CollectionInput) {
  return adminAction<number>(async () => {
    const d = collectionSchema.parse(input);
    const handle = d.handle || slugify(d.title);
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(handle)) fail('O endereço só pode ter letras minúsculas, números e hífens.');
    if (d.parentId) {
      if (d.id && (d.parentId === d.id || (await descendants(d.id)).includes(d.parentId))) fail('Uma coleção não pode ficar dentro dela mesma.');
      const [parent] = await db.select({ id: c.id }).from(c).where(eq(c.id, d.parentId));
      if (!parent) fail('Coleção pai não encontrada.');
    }
    const values = {
      title: d.title, handle, descriptionHtml: sanitizeHtml(d.descriptionHtml) || null, parentId: d.parentId, imageUrl: d.imageUrl,
      seoTitle: d.seoTitle || null, seoDescription: d.seoDescription || null, defaultSort: d.defaultSort, isVisible: d.isVisible, updatedAt: new Date(),
    };
    if (d.id) {
      const [old] = await db.select({ imageUrl: c.imageUrl }).from(c).where(eq(c.id, d.id));
      if (!old) fail('Coleção não encontrada.');
      await db.update(c).set(values).where(eq(c.id, d.id));
      if (old.imageUrl && old.imageUrl !== d.imageUrl) await deleteStoredFileIfUnused(old.imageUrl);
      return d.id;
    }
    const [{ max }] = await db.select({ max: sql<number>`coalesce(max(position), -1)::int` }).from(c);
    const [row] = await db.insert(c).values({ ...values, position: max + 1 }).returning({ id: c.id });
    return row.id;
  }, { message: 'Coleção salva!' });
}

export async function deleteCollectionAction(id: number) {
  return adminAction(async () => {
    const cid = z.number().int().positive().parse(id);
    const [col] = await db.select().from(c).where(eq(c.id, cid));
    if (!col) fail('Coleção não encontrada.');
    await db.transaction(async tx => {
      // children move up one level
      await tx.update(c).set({ parentId: col.parentId }).where(eq(c.parentId, cid));
      await tx.delete(c).where(eq(c.id, cid));
    });
    await deleteStoredFileIfUnused(col.imageUrl);
  }, { message: 'Coleção excluída. As subcoleções subiram um nível.' });
}

/** Moves a collection up/down among its siblings. */
export async function moveCollectionAction(id: number, dir: -1 | 1) {
  return adminAction(async () => {
    const cid = z.number().int().positive().parse(id);
    const [col] = await db.select().from(c).where(eq(c.id, cid));
    if (!col) fail('Coleção não encontrada.');
    const siblings = await db.select({ id: c.id }).from(c).where(col.parentId ? eq(c.parentId, col.parentId) : isNull(c.parentId)).orderBy(asc(c.position), asc(c.id));
    const i = siblings.findIndex(s => s.id === cid);
    const j = i + (dir < 0 ? -1 : 1);
    if (i < 0 || j < 0 || j >= siblings.length) return;
    [siblings[i], siblings[j]] = [siblings[j], siblings[i]];
    // re-number the whole tree so positions stay globally ordered (parents before children)
    const all = await db.select({ id: c.id, parentId: c.parentId, position: c.position }).from(c).orderBy(asc(c.position), asc(c.id));
    const order = (pid: number | null) => pid === col.parentId ? siblings.map(s => all.find(a => a.id === s.id)!) : all.filter(a => (a.parentId ?? null) === pid);
    const flat: number[] = [];
    const walk = (pid: number | null, depth: number) => { for (const n of order(pid)) { flat.push(n.id); if (depth < 6) walk(n.id, depth + 1); } };
    walk(null, 0);
    for (const a of all) if (!flat.includes(a.id)) flat.push(a.id);
    await db.transaction(async tx => {
      for (const [pos, id2] of flat.entries()) await tx.update(c).set({ position: pos }).where(eq(c.id, id2));
    });
  }, { message: '' });
}

/** Sets the products of a collection in the given (manual) order. */
export async function setCollectionProductsAction(id: number, productIds: number[]) {
  return adminAction(async () => {
    const cid = z.number().int().positive().parse(id);
    const ids = [...new Set(z.array(z.number().int().positive()).max(2000).parse(productIds))];
    const valid = ids.length ? (await db.select({ id: schema.products.id }).from(schema.products).where(inArray(schema.products.id, ids))).map(r => r.id) : [];
    await db.transaction(async tx => {
      await tx.delete(schema.productCollections).where(eq(schema.productCollections.collectionId, cid));
      const rows = ids.filter(i => valid.includes(i)).map((productId, position) => ({ productId, collectionId: cid, position }));
      if (rows.length) await tx.insert(schema.productCollections).values(rows);
    });
  }, { message: 'Produtos da coleção salvos.' });
}

export async function toggleCollectionVisibilityAction(id: number, visible: boolean) {
  return adminAction(async () => {
    await db.update(c).set({ isVisible: !!visible, updatedAt: new Date() }).where(and(eq(c.id, z.number().int().positive().parse(id))));
  }, { message: visible ? 'Coleção visível na loja.' : 'Coleção escondida da loja.' });
}
