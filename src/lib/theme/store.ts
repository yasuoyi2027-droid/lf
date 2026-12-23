import 'server-only';
// Reading/writing the ThemeDoc (settings 'theme.draft', 'theme.published', 'theme.history') and the per-request theme for the store.
import { cache } from 'react';
import { cookies } from 'next/headers';
import { eq, inArray } from 'drizzle-orm';
import { db, schema } from '@/lib/db';
import { getAdmin } from '@/lib/auth';
import { PREVIEW_COOKIE } from '@/lib/admin-host';
import { getSettings, saveSetting } from '@/lib/settings';
import { buildThemeFromLegacy } from './legacy';
import { normalizeDoc, type Section, type ThemeDoc } from './schema';

export const DRAFT_KEY = 'theme.draft';
export const PUBLISHED_KEY = 'theme.published';
export const HISTORY_KEY = 'theme.history';
export const HISTORY_MAX = 10;

export type HistoryEntry = { id: string; at: string; by: string; label?: string; doc: ThemeDoc };

async function readKey<T>(key: string): Promise<T | null> {
  const [row] = await db.select({ value: schema.settings.value }).from(schema.settings).where(eq(schema.settings.key, key)).limit(1);
  return (row?.value as T) ?? null;
}

async function writeKey(key: string, value: unknown) {
  await db.insert(schema.settings).values({ key, value }).onConflictDoUpdate({ target: schema.settings.key, set: { value, updatedAt: new Date() } });
}

export async function readDoc(kind: 'draft' | 'published'): Promise<ThemeDoc | null> {
  const raw = await readKey<ThemeDoc>(kind === 'draft' ? DRAFT_KEY : PUBLISHED_KEY);
  return raw ? normalizeDoc(raw) : null;
}

export const writeDoc = (kind: 'draft' | 'published', doc: ThemeDoc) => writeKey(kind === 'draft' ? DRAFT_KEY : PUBLISHED_KEY, doc);

/** Published theme; before the first migration it is built (not saved) from the old banners/sections/settings. */
export async function readPublished(): Promise<ThemeDoc> {
  return (await readDoc('published')) ?? (await buildThemeFromLegacy(db));
}

/** Draft for the editor (created from the published theme when missing). */
export async function readDraftForEditor(): Promise<{ draft: ThemeDoc; published: ThemeDoc }> {
  const rows = await db.select().from(schema.settings).where(inArray(schema.settings.key, [DRAFT_KEY, PUBLISHED_KEY]));
  const get = (k: string) => rows.find(r => r.key === k)?.value;
  let published = get(PUBLISHED_KEY) ? normalizeDoc(get(PUBLISHED_KEY)) : null;
  if (!published) { published = await buildThemeFromLegacy(db); await writeDoc('published', published); }
  let draft = get(DRAFT_KEY) ? normalizeDoc(get(DRAFT_KEY)) : null;
  if (!draft) { draft = published; await writeDoc('draft', draft); }
  return { draft, published };
}

export async function readHistory(): Promise<HistoryEntry[]> {
  const h = await readKey<HistoryEntry[]>(HISTORY_KEY);
  return Array.isArray(h) ? h : [];
}

export async function pushHistory(entry: HistoryEntry) {
  const h = await readHistory();
  await writeKey(HISTORY_KEY, [entry, ...h.filter(x => x.id !== entry.id)].slice(0, HISTORY_MAX));
}

/**
 * Keeps the old settings keys in step with the published theme, so everything that still reads them
 * (root layout colors/favicon, checkout logo and footer, e-mails, contact page) shows the same thing.
 */
export async function syncLegacySettings(doc: ThemeDoc) {
  const s = await getSettings();
  const g = doc.global;
  await saveSetting('store', { ...s.store, logoUrl: g.logoUrl, faviconUrl: g.faviconUrl, legalFooter: g.footer.legalText });
  await saveSetting('theme', { ...s.theme, ...g.colors, adbar: g.announcement.bg, font: g.font });
  await saveSetting('menu.header', g.header.menu);
  await saveSetting('menu.footer', { title: g.footer.menuTitle, items: g.footer.menu });
  if (g.social.instagram !== s.contact.instagram) await saveSetting('contact', { ...s.contact, instagram: g.social.instagram });
  const services = doc.home.find((x: Section) => x.type === 'services' && x.visible);
  if (services) {
    await saveSetting('home.services', services.blocks.map(b => ({ icon: String(b.settings.icon), title: String(b.settings.title ?? ''), description: String(b.settings.description ?? '') })));
  }
  const nl = doc.home.find((x: Section) => x.type === 'newsletter' && x.visible);
  if (nl) await saveSetting('texts', { ...s.texts, newsletterTitle: String(nl.settings.title ?? ''), newsletterText: String(nl.settings.text ?? '') });
}

/**
 * The theme for this request. Visitors always get the published theme; the draft is only used when the preview
 * cookie is there AND the request carries a valid admin session (the editor preview / "Visualizar").
 */
export const getStoreTheme = cache(async (): Promise<{ doc: ThemeDoc; preview: boolean }> => {
  const asked = (await cookies()).get(PREVIEW_COOKIE)?.value === '1';
  const preview = asked && ((await getAdmin())?.role ?? 'support') !== 'support';
  const doc = (preview ? await readDoc('draft') : null) ?? (await readPublished());
  return { doc, preview };
});
