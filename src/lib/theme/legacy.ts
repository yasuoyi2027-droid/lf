// Builds the first ThemeDoc from the data the store used before the theme editor existed
// (banners, home_sections and the settings keys store/theme/contact/menu.*/home.services/texts).
// Used by scripts/migrate-theme.ts and as a fallback when the theme was never migrated. No server-only imports (runs under tsx).
import { asc } from 'drizzle-orm';
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import * as schema from '../db/schema';
import { DEFAULT_GLOBAL, newId, normalizeDoc, type Block, type MenuItem, type Section, type ThemeDoc } from './schema';

type Db = PostgresJsDatabase<typeof schema>;
type Row = Record<string, unknown>;

export async function buildThemeFromLegacy(db: Db): Promise<ThemeDoc> {
  const [banners, sections, settingRows] = await Promise.all([
    db.select().from(schema.banners).orderBy(asc(schema.banners.position), asc(schema.banners.id)),
    db.select().from(schema.homeSections).orderBy(asc(schema.homeSections.position), asc(schema.homeSections.id)),
    db.select().from(schema.settings),
  ]);
  const s = Object.fromEntries(settingRows.map(r => [r.key, r.value])) as Record<string, unknown>;
  const store = (s.store ?? {}) as Row, theme = (s.theme ?? {}) as Row, contact = (s.contact ?? {}) as Row, texts = (s.texts ?? {}) as Row;
  const footer = (s['menu.footer'] ?? {}) as { title?: string; items?: MenuItem[] };
  const services = (s['home.services'] ?? []) as { icon: string; title: string; description: string }[];
  const str = (v: unknown, fb = '') => (typeof v === 'string' ? v : fb);
  const D = DEFAULT_GLOBAL;

  // slides: desktop and mobile banners paired by position (the store showed them as two independent lists)
  const active = banners.filter(b => b.isActive);
  const desk = active.filter(b => b.device === 'desktop');
  const mob = active.filter(b => b.device === 'mobile');
  const img = (b: typeof banners[number] | undefined) => b ? { url: b.imageUrl, width: b.width ?? (b.device === 'mobile' ? 1024 : 1580), height: b.height ?? (b.device === 'mobile' ? 1280 : 450) } : null;
  const slides: Block[] = Array.from({ length: Math.max(desk.length, mob.length) }, (_, i) => {
    const d = desk[i], m = mob[i];
    const link = d ? d.link || '' : m?.link || '';
    const mobileSame = !d || !m || (m.link || '') === (d.link || '');
    return { id: newId(), settings: { image: img(d), mobileImage: img(m), link, mobileSame, mobileLink: mobileSame ? '' : m?.link || '', alt: d?.alt || m?.alt || '' } };
  });

  const home: Section[] = [];
  home.push({ id: newId(), type: 'slideshow', visible: slides.length > 0, settings: { autoplay: true, speed: 5 }, blocks: slides });
  home.push({ id: newId(), type: 'services', visible: true, settings: {}, blocks: services.map(x => ({ id: newId(), settings: { icon: x.icon, title: x.title, description: x.description } })) });
  for (const sec of sections) {
    home.push({ id: newId(), type: 'product-carousel', visible: sec.isVisible, settings: { title: sec.title, source: 'manual', collectionId: null, productIds: sec.productIds, limit: 12 }, blocks: [] });
  }
  home.push({ id: newId(), type: 'newsletter', visible: true, settings: { label: 'Newsletter', title: str(texts.newsletterTitle, 'Receba todas as promoções'), text: str(texts.newsletterText, '') }, blocks: [] });
  home.push({ id: newId(), type: 'instagram', visible: !!str(contact.instagram), settings: { url: str(contact.instagram), title: 'Estamos no instagram', buttonLabel: 'SIGA-NOS' }, blocks: [] });

  return normalizeDoc({
    version: 1,
    global: {
      logoUrl: str(store.logoUrl, D.logoUrl), faviconUrl: str(store.faviconUrl, D.faviconUrl),
      colors: { primary: theme.primary, primaryDark: theme.primaryDark, background: theme.background, accentPink: theme.accentPink },
      font: str(theme.font, 'Montserrat'),
      announcement: { ...D.announcement, bg: theme.adbar ?? D.announcement.bg },
      header: { menu: (s['menu.header'] ?? []) as MenuItem[] },
      footer: { ...D.footer, menuTitle: footer.title || 'Departamentos', menu: footer.items ?? [], legalText: str(store.legalFooter) },
      social: { ...D.social, instagram: str(contact.instagram) },
      whatsappButton: true,
    },
    home,
  });
}
