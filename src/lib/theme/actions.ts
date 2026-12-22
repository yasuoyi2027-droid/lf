'use server';
// Server actions of the theme editor. Every action checks the admin session (adminAction / requireAdmin).
import { revalidatePath } from 'next/cache';
import { eq } from 'drizzle-orm';
import { db, schema } from '@/lib/db';
import { adminAction, fail } from '@/lib/admin/action';
import { sanitizeHtml } from '@/lib/admin/sanitize';
import { storeImage, type StoredFile } from '@/lib/admin/storage';
import { randomToken } from '@/lib/crypto';
import { isSafeLink, normalizeDoc, type MenuItem, type PageEdit, type ThemeDoc } from './schema';
import { pushHistory, readDoc, readDraftForEditor, readHistory, syncLegacySettings, writeDoc } from './store';

const clean = (doc: unknown) => normalizeDoc(doc, sanitizeHtml);

/** Written by savePageAction (src/lib/admin/actions/storefront.ts): editor page edits made obsolete by a newer save in Páginas. */
const STALE_PAGE_EDITS = 'admin.theme.stalePageEdits';

/**
 * Drops page edits that are exactly the old text a newer save in "Loja online → Páginas" replaced (an editor tab
 * left open still holds it), so autosave/Publicar never write the older text over the newer one.
 * A different text means it was typed in the editor afterwards, and that newest edit is kept.
 */
async function withoutStalePageEdits(doc: ThemeDoc): Promise<ThemeDoc> {
  const [row] = await db.select({ value: schema.settings.value }).from(schema.settings).where(eq(schema.settings.key, STALE_PAGE_EDITS)).limit(1);
  const stale = row?.value && typeof row.value === 'object' ? (row.value as Record<string, PageEdit>) : {};
  const pages = { ...doc.pages };
  for (const [id, p] of Object.entries(pages)) {
    const old = stale[id];
    if (old && old.title === p.title && old.bodyHtml === p.bodyHtml) delete pages[id];
  }
  return { ...doc, pages };
}

/** Autosave of the editor (no revalidation: the preview refreshes itself). */
export async function saveDraftAction(doc: ThemeDoc) {
  return adminAction<{ savedAt: string }>(async () => {
    if (JSON.stringify(doc).length > 1_500_000) fail('O tema ficou grande demais. Remova algumas partes.');
    await writeDoc('draft', await withoutStalePageEdits(clean(doc)));
    return { savedAt: new Date().toISOString() };
  }, { revalidate: false });
}

/** Publicar: the draft becomes the live store, a copy goes to "Versões". */
export async function publishAction(doc: ThemeDoc) {
  return adminAction<{ doc: ThemeDoc }>(async user => {
    const d = await withoutStalePageEdits(clean(doc));
    // institutional page edits are written to the pages table and leave the theme
    for (const [id, p] of Object.entries(d.pages)) {
      await db.update(schema.pages).set({ title: p.title, bodyHtml: p.bodyHtml, updatedAt: new Date() }).where(eq(schema.pages.id, Number(id)));
    }
    const published: ThemeDoc = { ...d, pages: {} };
    await writeDoc('published', published);
    await writeDoc('draft', published);
    await pushHistory({ id: randomToken(6), at: new Date().toISOString(), by: user.name, doc: published });
    await syncLegacySettings(published);
    revalidatePath('/', 'layout');
    return { doc: published };
  }, { revalidate: false, message: 'Loja publicada!' });
}

/** Descartar alterações: the draft goes back to what is live. */
export async function discardDraftAction() {
  return adminAction<{ doc: ThemeDoc }>(async () => {
    const { published } = await readDraftForEditor();
    await writeDoc('draft', published);
    return { doc: published };
  }, { revalidate: false, message: 'Alterações descartadas.' });
}

export type VersionInfo = { id: string; at: string; by: string; label?: string; sections: number };

export async function listVersionsAction() {
  return adminAction<VersionInfo[]>(async () => (await readHistory()).map(h => ({ id: h.id, at: h.at, by: h.by, label: h.label, sections: h.doc.home?.length ?? 0 })), { revalidate: false });
}

/** Puts an old version in the draft (the store only changes after Publicar). */
export async function restoreVersionAction(id: string) {
  return adminAction<{ doc: ThemeDoc }>(async () => {
    const v = (await readHistory()).find(h => h.id === id);
    if (!v) fail('Versão não encontrada.');
    const doc = clean(v.doc);
    await writeDoc('draft', doc);
    return { doc };
  }, { revalidate: false, message: 'Versão carregada. Confira e clique em Publicar.' });
}

export async function uploadThemeImageAction(formData: FormData) {
  return adminAction<StoredFile>(async () => storeImage(formData.get('file'), formData.get('folder') === 'brand' ? 'brand' : 'banners'), { revalidate: false });
}

/** Text of an institutional page, for the editor (the draft edit wins when there is one). */
export async function pageContentAction(id: number) {
  return adminAction<{ id: number; title: string; bodyHtml: string; handle: string }>(async () => {
    const [p] = await db.select({ id: schema.pages.id, title: schema.pages.title, bodyHtml: schema.pages.bodyHtml, handle: schema.pages.handle }).from(schema.pages).where(eq(schema.pages.id, Number(id)));
    if (!p) fail('Página não encontrada.');
    return p;
  }, { revalidate: false });
}

/**
 * The "Menus" screen saves right away (as it always did): the menu is written to both the draft and the live theme,
 * plus the old settings keys.
 */
export async function saveMenusNowAction(input: { header?: MenuItem[]; footer?: { title: string; items: MenuItem[] } }) {
  return adminAction(async () => {
    // items without a name or link used to vanish silently on save: say what is missing instead
    const check = (items: MenuItem[] | undefined) => {
      for (const i of items ?? []) {
        if (!String(i?.title ?? '').trim()) fail('Todo item do menu precisa de um nome.');
        const url = String(i?.url ?? '').trim();
        if (!url) fail(`O item “${String(i.title).trim()}” está sem link. Escolha para onde ele leva.`);
        if (!isSafeLink(url)) fail(`O link de “${String(i.title).trim()}” não é válido. Use /caminho/ ou https://…`);
        check(i.children);
      }
    };
    check(input.header);
    check(input.footer?.items);
    const { draft, published } = await readDraftForEditor();
    const patch = (d: ThemeDoc): ThemeDoc => clean({
      ...d,
      global: {
        ...d.global,
        header: input.header ? { menu: input.header } : d.global.header,
        footer: input.footer ? { ...d.global.footer, menuTitle: input.footer.title, menu: input.footer.items } : d.global.footer,
      },
    });
    const pub = patch(published);
    await writeDoc('published', pub);
    await writeDoc('draft', patch(draft));
    await syncLegacySettings(pub);
  }, { message: 'Menu salvo e publicado!' });
}

export async function currentDraftAction() {
  return adminAction<ThemeDoc>(async () => (await readDoc('draft')) ?? (await readDraftForEditor()).draft, { revalidate: false });
}
