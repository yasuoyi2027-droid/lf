import Link from 'next/link';
import Image from 'next/image';
import { Fragment } from 'react';
import { isSort, listProducts, type ListParams, type Sort } from '@/lib/catalog';
import { normSize } from '@/lib/colors';
import { parseBRL } from '@/lib/money';
import { ProductCard } from './ProductCard';
import { MaybeLink } from '@/components/offers/SmallParts';
import { HomeSections } from './sections/HomeSections';
import { getStoreTheme } from '@/lib/theme/store';
import { ActiveChips, FilterPanel, GridArea, ListingShell, MobileControls, SortSelect } from './Listing';

export type SearchParams = Record<string, string | string[] | undefined>;
const all = (v: string | string[] | undefined) => (Array.isArray(v) ? v : v ? [v] : []).map(s => s.slice(0, 60)).slice(0, 20);
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

type Props = {
  sp: SearchParams;
  title: string;
  descriptionHtml?: string | null;
  description?: string | null;
  crumbs: { title: string; href?: string }[];
  base: Pick<ListParams, 'collectionIds' | 'productIds' | 'q' | 'orderCollectionId'>;
  defaultSort?: string;
  categories: { title: string; href: string; on: boolean }[];
  subcats?: { title: string; href: string }[];
  emptyText?: string;
  /** collection cover, used on top only when there is no banner and the theme allows it */
  imageUrl?: string | null;
  banner?: { url: string | null; mobileUrl: string | null; link: string | null };
  /** offer pages carry their own banner whatever the theme says */
  forceBanner?: boolean;
  /** small label over the title (offer pages) */
  badge?: React.ReactNode;
};

export function Crumbs({ items }: { items: { title: string; href?: string }[] }) {
  return (
    <nav className="crumbs" aria-label="Você está em">
      {items.map((c, i) => (
        <Fragment key={i}>
          {c.href && i < items.length - 1 ? <><Link href={c.href}>{c.title}</Link><span className="sep">&gt;</span></> : <span className="cur" aria-current="page">{c.title}</span>}
        </Fragment>
      ))}
    </nav>
  );
}

export async function ListingView({ sp, title, descriptionHtml, description, crumbs, base, defaultSort, categories, subcats, emptyText, imageUrl, banner, forceBanner, badge }: Props) {
  const { doc, preview } = await getStoreTheme();
  const t = doc.templates.collection; // Personalizar loja → Página de categoria
  const showFilters = t.showFilters !== false;
  const gridStyle = { ...(t.colsDesktop !== '4' ? { '--cols-d': t.colsDesktop } : {}), ...(t.colsMobile !== '2' ? { '--cols-m': t.colsMobile } : {}) } as React.CSSProperties;
  const sortParam = one(sp.sort_by);
  const sort: Sort = isSort(sortParam) ? sortParam : isSort(defaultSort) ? defaultSort : 'created-descending';
  const colors = all(sp.cor), sizes = all(sp.tam).map(normSize);
  const minS = one(sp.min), maxS = one(sp.max);
  const priceMin = minS ? parseBRL(minS) : null, priceMax = maxS ? parseBRL(maxS) : null;
  const page = Math.max(1, Number.parseInt(one(sp.mpage) || '1', 10) || 1);
  const res = await listProducts({ ...base, colors, sizes, priceMin, priceMax, sort, page, perPage: Number(t.perPage) || 12 });
  const bn = t.showBanner !== true && !forceBanner ? null : banner?.url || banner?.mobileUrl ? banner : t.coverAsBanner === true && imageUrl ? { url: imageUrl, mobileUrl: null, link: null } : null;
  const current = { colors, sizes, min: minS, max: maxS };
  const filterProps = { facets: res.facets, current, categories };
  const nextParams = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) if (k !== 'mpage') all(v).forEach(x => nextParams.append(k, x));
  nextParams.set('mpage', String(page + 1));

  const view = (
    <ListingShell>
      {bn && (
        <MaybeLink href={bn.link ?? ''} label={`Banner de ${title}`} style={{ display: 'block' }}>
          <span className="cat-banner d"><Image src={(bn.url ?? bn.mobileUrl)!} alt={title} fill sizes="100vw" priority /></span>
          <span className={'cat-banner m' + (bn.mobileUrl ? ' own' : '')}><Image src={(bn.mobileUrl ?? bn.url)!} alt={title} fill sizes="100vw" priority /></span>
        </MaybeLink>
      )}
      <div className={'cat-head' + (t.titleAlign === 'left' ? ' left' : '')}>
        <div className="mobile-only" style={{ marginBottom: 16 }}><Crumbs items={crumbs} /></div>
        {badge}
        <h1>{title}</h1>
        {t.showDescription === false ? null : descriptionHtml ? <div className="d" dangerouslySetInnerHTML={{ __html: descriptionHtml }} /> : description ? <div className="d">{description}</div> : null}
        {t.showSubcats !== false && subcats && subcats.length > 0 && (
          <div className="subcats">{subcats.map(s => <Link key={s.href} href={s.href}>{s.title}</Link>)}</div>
        )}
      </div>
      <div className="container">
        <div className="cat-bar"><Crumbs items={crumbs} />{t.showSort !== false && <SortSelect value={sort} />}</div>
        <MobileControls {...filterProps} sort={sort} total={res.total} noFilters={!showFilters} />
        <div className={'cat-body' + (showFilters ? '' : ' no-filters')}>
          {showFilters && <aside className="filters" aria-label="Filtros"><FilterPanel {...filterProps} /></aside>}
          <GridArea>
            <ActiveChips current={current} />
            {res.items.length ? (
              <div className="pgrid" style={gridStyle}>
                {res.items.map((p, i) => <ProductCard key={p.id} p={p} index={i} eager={i === 0 && page === 1} aboveFold={i < 4 && page === 1} sizes="(max-width: 991px) 46vw, 220px" />)}
              </div>
            ) : (
              <div className="empty">
                <p>{res.total === 0 && (colors.length || sizes.length || minS || maxS) ? 'Nenhum produto encontrado com esses filtros.' : emptyText ?? 'Nenhum produto encontrado.'}</p>
                {/* never a dead end: a way back to the products */}
                <Link className="btn-pill" href="/produtos/" style={{ maxWidth: 280, margin: '18px auto 0' }}>Ver todos os produtos</Link>
              </div>
            )}
            {res.hasMore && (
              <div className="load-more">
                <Link className="btn-pill" href={`?${nextParams.toString()}`} scroll={false}>{String(t.moreLabel || 'Mostrar mais produtos')}</Link>
                <span>Mostrando {res.items.length} de {res.total}</span>
              </div>
            )}
          </GridArea>
        </div>
      </div>
    </ListingShell>
  );
  return (
    <>
      <HomeSections sections={doc.areas['collection.top']} preview={preview} />
      {preview ? <div data-section-id="collection" data-section-label="Página de categoria">{view}</div> : view}
      <HomeSections sections={doc.areas['collection.bottom']} preview={preview} />
    </>
  );
}
