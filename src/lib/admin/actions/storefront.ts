'use server';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db, schema } from '@/lib/db';
import { getSettings, saveSetting, type MenuItem } from '@/lib/settings';
import { adminAction, fail } from '../action';
import { sanitizeHtml } from '../sanitize';
import { deleteStoredFileIfUnused } from '../storage';
import { slugify } from '../format';
import { readDoc, writeDoc } from '@/lib/theme/store';
import type { PageEdit } from '@/lib/theme/schema';

const imageUrl = z.string().max(1000).refine(u => (u.startsWith('/') && !u.startsWith('//') && !u.includes('..')) || /^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\//i.test(u), 'Imagem inválida.');
/** Store links: internal paths ("/produtos/x/") or full http(s) URLs. */
const link = z.string().trim().max(500).refine(u => u === '' || /^\/(?!\/)/.test(u) || /^https?:\/\//i.test(u) || /^(mailto|tel):/i.test(u), 'Link inválido: use /caminho/ ou https://…');
const id = z.number().int().positive();

/* ---------------- banners ---------------- */

const bannerSchema = z.object({
  id: id.optional(), imageUrl, device: z.enum(['desktop', 'mobile']), link: link.nullable(), alt: z.string().trim().max(200).nullable(),
  width: z.number().int().nullable(), height: z.number().int().nullable(), isActive: z.boolean(),
});
export type BannerInput = z.infer<typeof bannerSchema>;

export async function saveBannerAction(input: BannerInput) {
  return adminAction(async () => {
    const d = bannerSchema.parse(input);
    const values = { imageUrl: d.imageUrl, device: d.device, link: d.link || null, alt: d.alt || null, width: d.width, height: d.height, isActive: d.isActive };
    if (d.id) {
      const [old] = await db.select({ imageUrl: schema.banners.imageUrl }).from(schema.banners).where(eq(schema.banners.id, d.id));
      if (!old) fail('Banner não encontrado.');
      await db.update(schema.banners).set(values).where(eq(schema.banners.id, d.id));
      if (old.imageUrl !== d.imageUrl) await deleteStoredFileIfUnused(old.imageUrl);
    } else {
      const [{ max }] = await db.select({ max: sql<number>`coalesce(max(position), -1)::int` }).from(schema.banners).where(eq(schema.banners.device, d.device));
      await db.insert(schema.banners).values({ ...values, position: max + 1 });
    }
  }, { message: 'Banner salvo!' });
}

export async function reorderBannersAction(device: 'desktop' | 'mobile', ids: number[]) {
  return adminAction(async () => {
    const dev = z.enum(['desktop', 'mobile']).parse(device);
    const list = z.array(id).max(200).parse(ids);
    await db.transaction(async tx => {
      for (const [i, bid] of list.entries()) await tx.update(schema.banners).set({ position: i }).where(and(eq(schema.banners.id, bid), eq(schema.banners.device, dev)));
    });
  }, { message: 'Ordem salva.' });
}

export async function deleteBannerAction(bannerId: number) {
  return adminAction(async () => {
    const [b] = await db.delete(schema.banners).where(eq(schema.banners.id, id.parse(bannerId))).returning({ imageUrl: schema.banners.imageUrl });
    if (b) await deleteStoredFileIfUnused(b.imageUrl);
  }, { message: 'Banner excluído.' });
}

/* ---------------- home sections ---------------- */

const sectionSchema = z.object({ id: id.optional(), title: z.string().trim().min(1, 'Dê um título à seção.').max(100), productIds: z.array(id).max(60, 'No máximo 60 produtos por seção.'), isVisible: z.boolean() });
export type SectionInput = z.infer<typeof sectionSchema>;

export async function saveSectionAction(input: SectionInput) {
  return adminAction<number>(async () => {
    const d = sectionSchema.parse(input);
    const ids = [...new Set(d.productIds)];
    const valid = ids.length ? (await db.select({ id: schema.products.id }).from(schema.products).where(inArray(schema.products.id, ids))).map(r => r.id) : [];
    const values = { title: d.title, productIds: ids.filter(i => valid.includes(i)), isVisible: d.isVisible };
    if (d.id) { await db.update(schema.homeSections).set(values).where(eq(schema.homeSections.id, d.id)); return d.id; }
    const [{ max }] = await db.select({ max: sql<number>`coalesce(max(position), -1)::int` }).from(schema.homeSections);
    const [row] = await db.insert(schema.homeSections).values({ ...values, position: max + 1 }).returning({ id: schema.homeSections.id });
    return row.id;
  }, { message: 'Seção salva!' });
}

export async function moveSectionAction(sectionId: number, dir: -1 | 1) {
  return adminAction(async () => {
    const rows = await db.select({ id: schema.homeSections.id }).from(schema.homeSections).orderBy(asc(schema.homeSections.position), asc(schema.homeSections.id));
    const i = rows.findIndex(r => r.id === id.parse(sectionId));
    const j = i + (dir < 0 ? -1 : 1);
    if (i < 0 || j < 0 || j >= rows.length) return;
    [rows[i], rows[j]] = [rows[j], rows[i]];
    await db.transaction(async tx => { for (const [pos, r] of rows.entries()) await tx.update(schema.homeSections).set({ position: pos }).where(eq(schema.homeSections.id, r.id)); });
  }, { message: '' });
}

export async function deleteSectionAction(sectionId: number) {
  return adminAction(async () => { await db.delete(schema.homeSections).where(eq(schema.homeSections.id, id.parse(sectionId))); }, { message: 'Seção excluída.' });
}

/* ---------------- pages ---------------- */

const RESERVED = ['admin', 'api', 'produtos', 'checkout', 'carrinho', 'pedido', 'avaliar', 'busca', 'conta', 'products', 'banners', 'brand', 'payment', 'uploads', 'rte', 'contato'];
const pageSchema = z.object({
  id: id.optional(), title: z.string().trim().min(1, 'Informe o título.').max(150), handle: z.string().trim().toLowerCase().max(120),
  bodyHtml: z.string().max(200_000), seoTitle: z.string().trim().max(200).nullable(), seoDescription: z.string().trim().max(500).nullable(), isVisible: z.boolean(),
});
export type PageInput = z.infer<typeof pageSchema>;

export async function savePageAction(input: PageInput) {
  return adminAction<number>(async () => {
    const d = pageSchema.parse(input);
    const handle = d.handle || slugify(d.title);
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(handle)) fail('O endereço só pode ter letras minúsculas, números e hífens.');
    if (RESERVED.includes(handle)) fail('Esse endereço é reservado pela loja. Escolha outro.');
    const [clash] = await db.select({ id: schema.collections.id }).from(schema.collections).where(and(eq(schema.collections.handle, handle), sql`${schema.collections.parentId} is null`));
    if (clash) fail('Já existe uma coleção com esse endereço. Escolha outro.');
    const values = { title: d.title, handle, bodyHtml: sanitizeHtml(d.bodyHtml), seoTitle: d.seoTitle || null, seoDescription: d.seoDescription || null, isVisible: d.isVisible, updatedAt: new Date() };
    if (d.id) {
      await db.update(schema.pages).set(values).where(eq(schema.pages.id, d.id));
      await dropEditorPageEdit(d.id);
      return d.id;
    }
    const [row] = await db.insert(schema.pages).values(values).returning({ id: schema.pages.id });
    return row.id;
  }, { message: 'Página salva!' });
}

/** Same key as in src/lib/theme/actions.ts: page edits of the theme editor that a later save here made obsolete. */
const STALE_PAGE_EDITS = 'admin.theme.stalePageEdits';

/**
 * The page was just saved here, so an older edit of it waiting in the theme editor's draft must not overwrite it
 * on "Publicar". It leaves the draft, and its content is remembered so an editor tab still open with the old text
 * cannot bring it back (publish/autosave drop an entry that is exactly that old text).
 */
async function dropEditorPageEdit(pageId: number) {
  const key = String(pageId);
  const draft = await readDoc('draft');
  const old = draft?.pages[key];
  if (!draft || !old) return;
  const pages = { ...draft.pages };
  delete pages[key];
  await writeDoc('draft', { ...draft, pages });
  const [row] = await db.select({ value: schema.settings.value }).from(schema.settings).where(eq(schema.settings.key, STALE_PAGE_EDITS)).limit(1);
  const prev = row?.value && typeof row.value === 'object' ? (row.value as Record<string, PageEdit>) : {};
  const value = Object.fromEntries(Object.entries({ ...prev, [key]: old }).slice(-50));
  await db.insert(schema.settings).values({ key: STALE_PAGE_EDITS, value })
    .onConflictDoUpdate({ target: schema.settings.key, set: { value, updatedAt: new Date() } });
}

export async function deletePageAction(pageId: number) {
  return adminAction(async () => { await db.delete(schema.pages).where(eq(schema.pages.id, id.parse(pageId))); }, { message: 'Página excluída. Revise os menus que apontavam para ela.' });
}

/* ---------------- menus ---------------- */

type MenuIn = { title: string; url: string; children: MenuIn[] };
const menuItem: z.ZodType<MenuIn> = z.lazy(() => z.object({
  title: z.string().trim().min(1, 'Todo item do menu precisa de um nome.').max(80),
  url: link.refine(u => u !== '', 'Todo item do menu precisa de um link.'),
  children: z.array(menuItem).max(60),
}));
function depth(items: MenuIn[]): number { return items.length ? 1 + Math.max(...items.map(i => depth(i.children))) : 0; }

export async function saveHeaderMenuAction(items: MenuItem[]) {
  return adminAction(async () => {
    const d = z.array(menuItem).max(30).parse(items);
    if (depth(d) > 3) fail('O menu aceita no máximo 3 níveis.');
    await saveSetting('menu.header', d);
  }, { message: 'Menu principal salvo!' });
}

export async function saveFooterMenuAction(input: { title: string; items: MenuItem[] }) {
  return adminAction(async () => {
    const d = z.object({ title: z.string().trim().max(60), items: z.array(menuItem).max(30) }).parse(input);
    if (depth(d.items) > 1) fail('O menu do rodapé tem um nível só.');
    await saveSetting('menu.footer', d);
  }, { message: 'Menu do rodapé salvo!' });
}

/* ---------------- texts, services, appearance ---------------- */

export async function saveTextsAction(input: { productsDescription: string; newsletterTitle: string; newsletterText: string }) {
  return adminAction(async () => {
    const d = z.object({ productsDescription: z.string().trim().max(2000), newsletterTitle: z.string().trim().max(120), newsletterText: z.string().trim().max(500) }).parse(input);
    await saveSetting('texts', d);
  }, { message: 'Textos salvos!' });
}

export async function saveServicesAction(items: { icon: string; title: string; description: string }[]) {
  return adminAction(async () => {
    const d = z.array(z.object({
      icon: z.enum(['whatsapp-circle', 'credit-card-circle', 'shipping-circle', 'returns-circle', 'security-circle']),
      title: z.string().trim().min(1, 'Cada serviço precisa de um título.').max(60), description: z.string().trim().max(120),
    })).max(6, 'No máximo 6 serviços.').parse(items);
    await saveSetting('home.services', d);
  }, { message: 'Serviços salvos!' });
}

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Cor inválida (use #RRGGBB).');
export async function saveAppearanceAction(input: { logoUrl: string; faviconUrl: string; theme: { primary: string; primaryDark: string; background: string; accentPink: string; adbar: string } }) {
  return adminAction(async () => {
    const d = z.object({
      logoUrl: imageUrl, faviconUrl: imageUrl,
      theme: z.object({ primary: hex, primaryDark: hex, background: hex, accentPink: hex, adbar: hex }),
    }).parse(input);
    const s = await getSettings();
    const oldLogo = s.store.logoUrl, oldFav = s.store.faviconUrl;
    await saveSetting('store', { ...s.store, logoUrl: d.logoUrl, faviconUrl: d.faviconUrl });
    await saveSetting('theme', { ...s.theme, ...d.theme });
    if (oldLogo !== d.logoUrl) await deleteStoredFileIfUnused(oldLogo);
    if (oldFav !== d.faviconUrl) await deleteStoredFileIfUnused(oldFav);
  }, { owner: true, message: 'Aparência salva!' });
}

/* ---------------- link targets (for the link picker) ---------------- */

export type LinkTarget = { kind: 'collection' | 'page' | 'product' | 'fixed'; title: string; url: string; depth?: number };

export async function linkTargetsAction() {
  return adminAction<LinkTarget[]>(async () => {
    const { collectionOptions } = await import('../queries/products');
    const [cols, pages, products] = await Promise.all([
      collectionOptions(),
      db.select({ title: schema.pages.title, handle: schema.pages.handle }).from(schema.pages).orderBy(asc(schema.pages.title)),
      db.select({ title: schema.products.title, handle: schema.products.handle }).from(schema.products).where(eq(schema.products.status, 'active')).orderBy(asc(schema.products.title)),
    ]);
    return [
      { kind: 'fixed' as const, title: 'Página inicial', url: '/' },
      { kind: 'fixed' as const, title: 'Todos os produtos', url: '/produtos/' },
      { kind: 'fixed' as const, title: 'Contato', url: '/contato/' },
      ...cols.map(c => ({ kind: 'collection' as const, title: c.title, url: c.path, depth: c.depth })),
      ...pages.map(p => ({ kind: 'page' as const, title: p.title, url: `/${p.handle}/` })),
      ...products.map(p => ({ kind: 'product' as const, title: p.title, url: `/produtos/${p.handle}/` })),
    ];
  }, { message: '', revalidate: false });
}
