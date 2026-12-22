'use server';
import { and, eq, inArray, notInArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db, schema } from '@/lib/db';
import { parseVideo } from '@/lib/video';
import { queueBackInStock } from '@/lib/stock-alerts';
import { adminAction, fail } from '../action';
import { sanitizeHtml } from '../sanitize';
import { deleteStoredFileIfUnused, storeImage, type StoredFile } from '../storage';
import { slugify } from '../format';

const handleSchema = z.string().trim().toLowerCase().min(1, 'Informe o endereço (handle).').max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'O endereço só pode ter letras minúsculas, números e hífens.');
const imageUrl = z.string().max(1000).refine(
  u => (u.startsWith('/') && !u.startsWith('//') && !u.includes('..')) || /^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\//i.test(u),
  'Imagem inválida.',
);
const cents = z.number().int().min(0).max(100_000_00);
const optInt = z.number().int().min(0).max(1_000_000).nullable();

const productSchema = z.object({
  id: z.number().int().positive().optional(),
  title: z.string().trim().min(1, 'Informe o nome do produto.').max(200),
  handle: z.string().trim().max(120),
  descriptionHtml: z.string().max(100_000),
  status: z.enum(['active', 'draft', 'archived']),
  vendor: z.string().trim().max(100).nullable(),
  tags: z.array(z.string().trim().toLowerCase().min(1).max(50)).max(50),
  seoTitle: z.string().trim().max(200).nullable(),
  seoDescription: z.string().trim().max(500).nullable(),
  weightGrams: optInt, heightCm: optInt, widthCm: optInt, lengthCm: optInt,
  collectionIds: z.array(z.number().int().positive()).max(100),
  videoUrl: z.string().trim().max(500).nullable().refine(v => !v || !!parseVideo(v), 'Esse vídeo não é aceito. Envie o arquivo ou use um link do YouTube.'),
  lookIds: z.array(z.number().int().positive()).max(4, 'Escolha até 4 peças para o look.'),
  options: z.array(z.object({ name: z.string().trim().min(1, 'Dê um nome à opção (ex.: Tam).').max(40), values: z.array(z.string().trim().min(1).max(60)).min(1, 'Cada opção precisa de pelo menos um valor.').max(60) })).max(3, 'No máximo 3 opções.'),
  images: z.array(z.object({ id: z.number().int().positive().optional(), url: imageUrl, alt: z.string().max(300).nullable(), width: z.number().int().nullable(), height: z.number().int().nullable() })).max(40),
  variants: z.array(z.object({
    id: z.number().int().positive().optional(),
    optionValues: z.array(z.string().max(60)),
    sku: z.string().trim().max(80).nullable(),
    priceCents: cents,
    compareAtCents: cents.nullable(),
    stock: z.number().int().min(-1000).max(1_000_000),
    trackStock: z.boolean(),
    weightGrams: optInt,
    imageUrl: z.string().max(1000).nullable(),
  })).min(1, 'O produto precisa de pelo menos uma variante.').max(300, 'Variantes demais (máx. 300).'),
});
export type ProductInput = z.infer<typeof productSchema>;

export async function saveProductAction(input: ProductInput) {
  return adminAction<number>(async () => {
    const d = productSchema.parse(input);
    const handle = handleSchema.parse(d.handle || slugify(d.title));
    // option combinations must be unique and match the options
    const keys = new Set<string>();
    for (const v of d.variants) {
      if (v.optionValues.length !== d.options.length) fail('As variantes não batem com as opções. Recarregue a página.');
      const k = v.optionValues.join('\u0001');
      if (keys.has(k)) fail('Existem variantes repetidas.');
      keys.add(k);
      if (v.compareAtCents != null && v.compareAtCents > 0 && v.compareAtCents <= v.priceCents) fail('O "preço de" precisa ser maior que o preço de venda (ou fique vazio).');
    }
    const names = d.options.map(o => o.name.toLowerCase());
    if (new Set(names).size !== names.length) fail('Há opções com o mesmo nome.');

    const values = {
      title: d.title, handle, descriptionHtml: sanitizeHtml(d.descriptionHtml), status: d.status, vendor: d.vendor || null, tags: [...new Set(d.tags)],
      seoTitle: d.seoTitle || null, seoDescription: d.seoDescription || null,
      weightGrams: d.weightGrams, heightCm: d.heightCm, widthCm: d.widthCm, lengthCm: d.lengthCm,
      videoUrl: d.videoUrl || null, lookIds: [...new Set(d.lookIds)].filter(x => x !== d.id), updatedAt: new Date(),
    };

    const removedUrls: string[] = [];
    const productId = await db.transaction(async tx => {
      let id = d.id;
      if (id) {
        const [before] = await tx.select({ video: schema.products.videoUrl }).from(schema.products).where(eq(schema.products.id, id));
        if (before?.video && before.video !== values.videoUrl) removedUrls.push(before.video);
        const r = await tx.update(schema.products).set(values).where(eq(schema.products.id, id)).returning({ id: schema.products.id });
        if (!r.length) fail('Produto não encontrado.');
      } else {
        const [{ min }] = await tx.select({ min: sql<number>`coalesce(min(position), 0)::int` }).from(schema.products);
        const [row] = await tx.insert(schema.products).values({ ...values, position: min - 1 }).returning({ id: schema.products.id });
        id = row.id;
      }

      // options
      await tx.delete(schema.productOptions).where(eq(schema.productOptions.productId, id));
      if (d.options.length) await tx.insert(schema.productOptions).values(d.options.map((o, i) => ({ productId: id!, name: o.name, values: o.values, position: i })));

      // images (positions are 1-based; variants point to them by position)
      const keepIds = d.images.filter(i => i.id).map(i => i.id!);
      const old = await tx.select({ id: schema.productImages.id, url: schema.productImages.url }).from(schema.productImages).where(eq(schema.productImages.productId, id));
      const toDelete = old.filter(o => !keepIds.includes(o.id));
      removedUrls.push(...toDelete.map(o => o.url));
      if (toDelete.length) await tx.delete(schema.productImages).where(inArray(schema.productImages.id, toDelete.map(o => o.id)));
      for (const [i, img] of d.images.entries()) {
        if (img.id && old.some(o => o.id === img.id)) await tx.update(schema.productImages).set({ position: i + 1, alt: img.alt }).where(eq(schema.productImages.id, img.id));
        else await tx.insert(schema.productImages).values({ productId: id, url: img.url, alt: img.alt, width: img.width, height: img.height, position: i + 1 });
      }
      const imagePos = (url: string | null) => { const i = url ? d.images.findIndex(im => im.url === url) : -1; return i >= 0 ? i + 1 : null; };

      // variants: keep ids for unchanged rows (carts and order items point to them)
      const oldVariants = await tx.select({ id: schema.productVariants.id }).from(schema.productVariants).where(eq(schema.productVariants.productId, id));
      const keepV = d.variants.filter(v => v.id && oldVariants.some(o => o.id === v.id)).map(v => v.id!);
      await tx.delete(schema.productVariants).where(keepV.length ? and(eq(schema.productVariants.productId, id), notInArray(schema.productVariants.id, keepV)) : eq(schema.productVariants.productId, id));
      for (const [i, v] of d.variants.entries()) {
        const row = {
          sku: v.sku || null, optionValues: v.optionValues, priceCents: v.priceCents, compareAtCents: v.compareAtCents || null, stock: v.stock,
          trackStock: v.trackStock, weightGrams: v.weightGrams, imagePosition: imagePos(v.imageUrl), position: i,
        };
        if (v.id && keepV.includes(v.id)) await tx.update(schema.productVariants).set(row).where(eq(schema.productVariants.id, v.id));
        else await tx.insert(schema.productVariants).values({ ...row, productId: id });
      }

      // collections
      const validCols = d.collectionIds.length ? (await tx.select({ id: schema.collections.id }).from(schema.collections).where(inArray(schema.collections.id, d.collectionIds))).map(c => c.id) : [];
      const current = await tx.select({ cid: schema.productCollections.collectionId }).from(schema.productCollections).where(eq(schema.productCollections.productId, id));
      const toRemove = current.map(c => c.cid).filter(c => !validCols.includes(c));
      if (toRemove.length) await tx.delete(schema.productCollections).where(and(eq(schema.productCollections.productId, id), inArray(schema.productCollections.collectionId, toRemove)));
      for (const cid of validCols.filter(c => !current.some(x => x.cid === c))) {
        const [{ max }] = await tx.select({ max: sql<number>`coalesce(max(position), -1)::int` }).from(schema.productCollections).where(eq(schema.productCollections.collectionId, cid));
        await tx.insert(schema.productCollections).values({ productId: id, collectionId: cid, position: max + 1 });
      }
      return id;
    });
    for (const u of removedUrls) await deleteStoredFileIfUnused(u);
    queueBackInStock();
    return productId;
  }, { message: 'Produto salvo!' });
}

export async function uploadImageAction(formData: FormData) {
  return adminAction<StoredFile>(async () => {
    const folder = String(formData.get('folder') ?? 'products');
    if (!['products', 'banners', 'collections', 'brand', 'pages'].includes(folder)) fail('Pasta inválida.');
    return storeImage(formData.get('file'), folder as 'products');
  }, { message: '', revalidate: false });
}

const ids = z.array(z.number().int().positive()).min(1, 'Selecione pelo menos um produto.').max(500);

export async function setProductsStatusAction(productIds: number[], status: 'active' | 'draft' | 'archived') {
  return adminAction(async () => {
    const list = ids.parse(productIds);
    z.enum(['active', 'draft', 'archived']).parse(status);
    await db.update(schema.products).set({ status, updatedAt: new Date() }).where(inArray(schema.products.id, list));
  }, { message: status === 'active' ? 'Produtos ativados.' : status === 'draft' ? 'Produtos movidos para rascunho.' : 'Produtos arquivados.' });
}

export async function deleteProductsAction(productIds: number[]) {
  return adminAction(async () => {
    const list = ids.parse(productIds);
    const [imgs, vids] = await Promise.all([
      db.select({ url: schema.productImages.url }).from(schema.productImages).where(inArray(schema.productImages.productId, list)),
      db.select({ url: schema.products.videoUrl }).from(schema.products).where(inArray(schema.products.id, list)),
    ]);
    await db.transaction(async tx => {
      // keep home sections consistent
      for (const pid of list) await tx.execute(sql`update products set look_ids = array_remove(look_ids, ${pid}) where ${pid} = any(look_ids)`);
      for (const pid of list) await tx.execute(sql`update home_sections set product_ids = array_remove(product_ids, ${pid}) where ${pid} = any(product_ids)`);
      await tx.delete(schema.products).where(inArray(schema.products.id, list));
    });
    for (const i of [...imgs, ...vids]) await deleteStoredFileIfUnused(i.url);
  }, { message: 'Produto(s) excluído(s).' });
}

export async function duplicateProductAction(productId: number) {
  return adminAction<number>(async () => {
    const id = z.number().int().positive().parse(productId);
    return db.transaction(async tx => {
      const [src] = await tx.select().from(schema.products).where(eq(schema.products.id, id));
      if (!src) fail('Produto não encontrado.');
      let handle = `${src.handle}-copia`.slice(0, 110);
      for (let n = 2; (await tx.select({ id: schema.products.id }).from(schema.products).where(eq(schema.products.handle, handle))).length; n++) handle = `${src.handle}-copia-${n}`.slice(0, 120);
      const { id: _id, createdAt: _c, updatedAt: _u, sourceId: _s, sourceUrl: _su, ...rest } = src;
      const [copy] = await tx.insert(schema.products).values({ ...rest, title: `${src.title} (cópia)`, handle, status: 'draft' }).returning({ id: schema.products.id });
      const [opts, imgs, vars, cols] = await Promise.all([
        tx.select().from(schema.productOptions).where(eq(schema.productOptions.productId, id)),
        tx.select().from(schema.productImages).where(eq(schema.productImages.productId, id)),
        tx.select().from(schema.productVariants).where(eq(schema.productVariants.productId, id)),
        tx.select().from(schema.productCollections).where(eq(schema.productCollections.productId, id)),
      ]);
      if (opts.length) await tx.insert(schema.productOptions).values(opts.map(({ id: _, ...o }) => ({ ...o, productId: copy.id })));
      if (imgs.length) await tx.insert(schema.productImages).values(imgs.map(({ id: _, ...o }) => ({ ...o, productId: copy.id })));
      if (vars.length) await tx.insert(schema.productVariants).values(vars.map(({ id: _, sourceId: _s2, ...o }) => ({ ...o, productId: copy.id })));
      if (cols.length) await tx.insert(schema.productCollections).values(cols.map(c => ({ ...c, productId: copy.id })));
      return copy.id;
    });
  }, { message: 'Cópia criada como rascunho.' });
}

export async function updateStockAction(updates: { variantId: number; stock: number }[]) {
  return adminAction(async () => {
    const list = z.array(z.object({ variantId: z.number().int().positive(), stock: z.number().int().min(0, 'Estoque não pode ser negativo.').max(1_000_000) })).min(1).max(300).parse(updates);
    await db.transaction(async tx => {
      for (const u of list) await tx.update(schema.productVariants).set({ stock: u.stock }).where(eq(schema.productVariants.id, u.variantId));
    });
    queueBackInStock();
  }, { message: 'Estoque atualizado.' });
}
