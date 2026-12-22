import { Fragment } from 'react';
import { SECTIONS, brasiliaTime, sectionTitle, youtubeId, type ImageRef, type Section } from '@/lib/theme/schema';
import { loadSectionData, type SectionData } from '@/lib/theme/data';
import { linkFixer } from '@/lib/catalog';
import { sanitizeHtml } from '@/lib/sanitize';
import { BannerSlider, type Banner } from '../BannerSlider';
import { Newsletter, ProductCarousel, Services } from '../HomeBits';
import { InstagramBlock } from '../InstagramBlock';
import { Benefits, Countdown, Faq, Marquee, Notice, SmallBanner } from '@/components/offers/SmallParts';
import { CollectionGrid, ImageBanner, ImageWithText, RichTextSection, Testimonials, VideoSection } from './ThemeSections';

const s = (v: unknown) => (typeof v === 'string' ? v : '');
const n = (v: unknown, fb: number) => (typeof v === 'number' ? v : fb);
const img = (v: unknown) => (v && typeof v === 'object' ? (v as ImageRef) : null);

type Fix = (link: string) => string;
const keep: Fix = l => l;

function slides(sec: Section, fix: Fix) {
  const desktop: Banner[] = [], mobile: Banner[] = [];
  for (const b of sec.blocks) {
    const d = img(b.settings.image), m = img(b.settings.mobileImage) ?? d;
    const link = fix(s(b.settings.link)) || null;
    const alt = s(b.settings.alt);
    if (d) desktop.push({ id: b.id + '-d', url: d.url, width: d.width || 1580, height: d.height || 450, link, alt });
    if (m) mobile.push({ id: b.id + '-m', url: m.url, width: m.width || 1024, height: m.height || 1280, link: b.settings.mobileSame === false ? fix(s(b.settings.mobileLink)) || null : link, alt });
  }
  return { desktop, mobile };
}

/** Renders one section, or null when it has nothing to show (empty sections are hidden from visitors). */
function render(sec: Section, data: SectionData | undefined, fix: Fix = keep, compact = false): React.ReactNode {
  const st = sec.settings;
  switch (sec.type) {
    case 'slideshow': {
      const { desktop, mobile } = slides(sec, fix);
      if (!desktop.length && !mobile.length) return null;
      return <BannerSlider desktop={desktop} mobile={mobile} autoplay={st.autoplay !== false} interval={n(st.speed, 5) * 1000} />;
    }
    case 'services': {
      const items = sec.blocks.map(b => ({ icon: s(b.settings.icon), title: s(b.settings.title), description: s(b.settings.description) })).filter(i => i.title || i.description);
      return items.length ? <Services items={items} /> : null;
    }
    case 'product-carousel':
      return data?.products?.length ? <ProductCarousel title={s(st.title)} products={data.products} /> : null;
    case 'collection-grid':
      return data?.tiles?.length ? <CollectionGrid title={s(st.title)} columns={Number(st.columns) || 4} tiles={data.tiles} /> : null;
    case 'image-with-text':
      if (!img(st.image) && !s(st.heading) && !s(st.text)) return null;
      return <ImageWithText image={img(st.image)} imagePosition={s(st.imagePosition)} heading={s(st.heading)} html={sanitizeHtml(s(st.text))} buttonLabel={s(st.buttonLabel)} buttonLink={fix(s(st.buttonLink))} tone={s(st.tone) || 'none'} />;
    case 'rich-text':
      if (!s(st.heading) && !s(st.text)) return null;
      return <RichTextSection heading={s(st.heading)} html={sanitizeHtml(s(st.text))} align={s(st.align)} buttonLabel={s(st.buttonLabel)} buttonLink={fix(s(st.buttonLink))} tone={s(st.tone) || 'none'} />;
    case 'image-banner': {
      const i = img(st.image) ?? img(st.mobileImage);
      if (!i) return null;
      return <ImageBanner image={i} mobileImage={img(st.mobileImage)} link={fix(s(st.link))} alt={s(st.alt)} heading={s(st.heading)} text={s(st.text)} buttonLabel={s(st.buttonLabel)} textColor={s(st.textColor)} overlay={n(st.overlay, 20)} />;
    }
    case 'video': {
      const id = youtubeId(s(st.url));
      return id ? <VideoSection title={s(st.title)} id={id} /> : null;
    }
    case 'instagram':
      return s(st.url) ? <InstagramBlock url={s(st.url)} title={s(st.title)} buttonLabel={s(st.buttonLabel)} /> : null;
    case 'newsletter':
      return <Newsletter label={s(st.label)} title={s(st.title)} text={s(st.text)} />;
    case 'testimonials':
      return data?.reviews?.length ? <Testimonials title={s(st.title)} reviews={data.reviews} /> : null;
    case 'faq': {
      const items = sec.blocks.map(b => ({ q: s(b.settings.q).trim(), a: s(b.settings.a).trim() })).filter(i => i.q && i.a);
      return items.length ? <Faq title={s(st.title)} items={items} compact={compact} /> : null;
    }
    case 'countdown': {
      const end = brasiliaTime(s(st.endsAt));
      if (!Number.isFinite(end) || end <= Date.now()) return null;
      return <Countdown title={s(st.title)} endsAt={s(st.endsAt)} buttonLabel={s(st.buttonLabel)} buttonLink={fix(s(st.buttonLink))} t={s(st.tone)} />;
    }
    case 'marquee':
      return s(st.text).trim() ? <Marquee text={s(st.text)} link={fix(s(st.link))} speed={s(st.speed)} t={s(st.tone)} /> : null;
    case 'notice':
      return s(st.title) || s(st.text) ? <Notice icon={s(st.icon)} title={s(st.title)} text={s(st.text)} t={s(st.tone)} /> : null;
    case 'small-banner': {
      const i = img(st.image);
      return i ? <SmallBanner url={i.url} width={i.width} height={i.height} link={fix(s(st.link))} alt={s(st.alt)} /> : null;
    }
    case 'benefits': {
      const items = sec.blocks.map(b => ({ icon: s(b.settings.icon), title: s(b.settings.title), description: s(b.settings.description) })).filter(i => i.title);
      return items.length ? <Benefits title={s(st.title)} items={items} /> : null;
    }
  }
}

const EMPTY_HINT: Partial<Record<Section['type'], string>> = {
  slideshow: 'Adicione um banner com imagem para ele aparecer.',
  services: 'Adicione pelo menos uma vantagem.',
  'product-carousel': 'Nenhum produto ativo encontrado com essa escolha.',
  'collection-grid': 'Escolha coleções que tenham produtos ativos.',
  'image-banner': 'Envie uma imagem.',
  video: 'Cole o link de um vídeo do YouTube.',
  instagram: 'Informe o link do perfil.',
  testimonials: 'Ainda não há avaliações aprovadas com essa nota.',
  faq: 'Escreva pelo menos uma pergunta com resposta.',
  countdown: 'Escolha um dia e hora que ainda não passaram.',
  marquee: 'Escreva a frase do letreiro.',
  notice: 'Escreva o título ou o texto do aviso.',
  'small-banner': 'Envie uma imagem.',
  benefits: 'Adicione pelo menos um selo.',
};
/** Parts without margins of their own: on full pages they get the page width and spacing. */
const BARE = new Set<Section['type']>(['faq', 'countdown']);

/**
 * The home page body. In the editor preview every section is wrapped with data-section-id so the editor bridge can
 * outline and select it, and empty sections show a hint instead of disappearing.
 */
export async function HomeSections({ sections, preview, compact = false }: { sections: Section[]; preview: boolean; /** narrow places: cart, checkout, thank-you page */ compact?: boolean }) {
  const visible = sections.filter(x => x.visible);
  // visitors never land on a 404 from a banner/button whose product or collection was removed (the editor sees the raw link)
  const links = visible.flatMap(sec => [sec.settings.link, sec.settings.buttonLink, ...sec.blocks.flatMap(b => [b.settings.link, b.settings.mobileLink])].map(s).filter(Boolean));
  const [data, fix] = await Promise.all([loadSectionData(visible), preview ? keep : linkFixer(links)]);
  return visible.map(sec => {
    const raw = render(sec, data.get(sec.id), fix, compact);
    const el = raw && !compact && BARE.has(sec.type) ? <section className="mx-auto mt-12 w-full max-w-[860px] px-4">{raw}</section> : raw && !compact && sec.type === 'marquee' ? <section className="mt-10">{raw}</section> : raw;
    if (!preview) return <Fragment key={sec.id}>{el}</Fragment>;
    return (
      <div key={sec.id} data-section-id={sec.id} data-section-label={sectionTitle(sec)}>
        {el ?? <div className={compact ? 'rounded-2xl border-2 border-dashed border-black/20 px-4 py-5 text-center text-[13px] [&>b]:block' : 'ts-empty'}><b>{SECTIONS[sec.type].name}</b><span>{EMPTY_HINT[sec.type] ?? 'Preencha esta seção para ela aparecer na loja.'}</span></div>}
      </div>
    );
  });
}
