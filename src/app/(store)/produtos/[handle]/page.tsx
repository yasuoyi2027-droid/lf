import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { seoTitle, getComplements, getLook, getProductByHandle, getRelated, productTrail, type ProductDetail } from '@/lib/catalog';
import { ProductSkeleton } from '@/components/store/Skeletons';
import { getProductReviews } from '@/lib/reviews';
import { getSettings } from '@/lib/settings';
import { kitsFor } from '@/lib/offers';
import { Crumbs } from '@/components/store/ListingView';
import { ProductView } from '@/components/store/ProductView';
import { ProductCarousel } from '@/components/store/HomeBits';
import { ShopTheLook } from '@/components/store/ShopTheLook';
import { RecentlyViewed } from '@/components/store/Favorites';
import { Reviews } from '@/components/store/Reviews';
import { tidyTitle } from '@/lib/colors';
import { parseDescription, summary } from '@/lib/description';
import { BuyExtras } from '@/components/store/BuyExtras';
import { ProductDetails } from '@/components/store/ProductDetails';
import { sanitizeHtml, stripHtml } from '@/components/store/sanitize';
import { HomeSections } from '@/components/store/sections/HomeSections';
import { getStoreTheme } from '@/lib/theme/store';

type Params = { params: Promise<{ handle: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const p = await getProductByHandle((await params).handle);
  if (!p) return { title: 'Produto não encontrado' };
  const details = parseDescription(p.descriptionHtml);
  const description = p.seoDescription || (details ? summary(details, tidyTitle(p.title)) : stripHtml(p.descriptionHtml)).slice(0, 200);
  const img = p.images[0];
  return {
    title: await seoTitle(p.seoTitle, p.title),
    description,
    alternates: { canonical: `/produtos/${p.handle}/` },
    openGraph: { type: 'website', title: p.seoTitle || p.title, description, images: img ? [{ url: img.url, width: img.width, height: img.height, alt: img.alt }] : undefined },
  };
}

export default async function ProductPage({ params }: Params) {
  const { handle } = await params;
  const p = await getProductByHandle(handle);
  if (!p) notFound(); // before any streaming, so unknown products get a real 404 status
  return <Suspense fallback={<ProductSkeleton />}><ProductBody p={p} /></Suspense>;
}

async function ProductBody({ p }: { p: ProductDetail }) {
  const [trail, reviews, related, complements, look, s, { doc, preview }] = await Promise.all([productTrail(p), getProductReviews(p.id), getRelated(p), getComplements(p), getLook(p), getSettings(), getStoreTheme()]);
  const details = parseDescription(p.descriptionHtml);
  const t = doc.templates.product; // Personalizar loja → Página do produto
  const kits = t.showPromos !== false ? await kitsFor(p.id) : [];
  const site = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/+$/, '');
  const abs = (u: string) => (/^https?:\/\//.test(u) ? u : site + u); // images can already be absolute (Vercel Blob)
  const cheapest = p.variants.reduce((a, b) => (b.priceCents < a.priceCents ? b : a));
  const jsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org', '@type': 'Product', name: p.title, url: `${site}/produtos/${p.handle}/`,
    image: p.images.slice(0, 6).map(i => abs(i.url)),
    description: details ? summary(details, tidyTitle(p.title)) : stripHtml(p.descriptionHtml).slice(0, 500), brand: { '@type': 'Brand', name: p.vendor?.trim() || s.store.name },
    sku: String(p.id),
    offers: {
      '@type': 'AggregateOffer', priceCurrency: 'BRL', lowPrice: (cheapest.priceCents / 100).toFixed(2),
      highPrice: (Math.max(...p.variants.map(v => v.priceCents)) / 100).toFixed(2), offerCount: p.variants.length,
      availability: p.variants.some(v => v.available) ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
    },
  };
  // only what customers wrote here: imported reviews never go to Google
  if (reviews.own.count > 0) {
    jsonLd.aggregateRating = { '@type': 'AggregateRating', ratingValue: reviews.own.avg, reviewCount: reviews.own.count, bestRating: 5, worstRating: 1 };
    jsonLd.review = reviews.items.filter(r => !r.source).slice(0, 5).map(r => ({
      '@type': 'Review', author: { '@type': 'Person', name: r.name }, datePublished: r.createdAt.slice(0, 10), reviewBody: r.body,
      reviewRating: { '@type': 'Rating', ratingValue: r.rating, bestRating: 5 },
    }));
  }
  const crumbs = [{ title: 'Início', href: '/' }, ...trail.map(x => ({ ...x, title: tidyTitle(x.title) })), { title: p.title }];
  const body = (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
      <ProductView
        p={{ id: p.id, handle: p.handle, title: p.title, images: p.images, options: p.options, variants: p.variants, sizeTable: p.sizeTable, video: p.video }}
        crumbs={<Crumbs items={crumbs} />}
        rating={reviews.count ? { avg: reviews.avg, count: reviews.count } : null}
        showShipping={t.showShipping !== false} extras={<BuyExtras t={t} shipping={s.shipping} />} kits={kits}
      />
      <div className="desc-wrap" id="descricao">
        <div className="desc-card">
          <h2>{String(t.descriptionTitle || 'Descrição')}</h2>
          {details && t.tidyDescription !== false ? <ProductDetails d={details} title={p.title} />
            : <div className="desc" dangerouslySetInnerHTML={{ __html: sanitizeHtml(p.descriptionHtml) }} />}
        </div>
        {t.showShare !== false && <Share url={`${site}/produtos/${p.handle}/`} title={p.title} image={p.images[0]?.url ? abs(p.images[0].url) : ''} />}
      </div>
      {t.showReviews !== false && <Reviews productId={p.id} summary={reviews} />}
      {t.showLook !== false && look.length > 0 && <ShopTheLook title={String(t.lookTitle || 'Compre o look')} products={[p, ...look].map(x => ({ id: x.id, handle: x.handle, title: x.title, images: x.images, options: x.options, variants: x.variants }))} />}
      {t.showRelated !== false && <ProductCarousel title={String(t.relatedTitle || 'Produtos relacionados')} products={related} dark />}
      {t.showComplements !== false && <ProductCarousel title={String(t.complementsTitle || 'Para comprar com esse produto')} products={complements} dark />}
      {t.showSeen !== false && <RecentlyViewed key={p.id} productId={p.id} />}
      <div style={{ height: 40 }} />
    </>
  );
  // in the theme editor the whole page is one clickable area ("Página do produto")
  return (
    <>
      <HomeSections sections={doc.areas['product.top']} preview={preview} />
      {preview ? <div data-section-id="product" data-section-label="Página do produto">{body}</div> : body}
      <HomeSections sections={doc.areas['product.bottom']} preview={preview} />
    </>
  );
}

function Share({ url, title, image }: { url: string; title: string; image: string }) {
  const u = encodeURIComponent(url), t = encodeURIComponent(title);
  return (
    <div className="share">
      <a href={`https://www.facebook.com/sharer/sharer.php?u=${u}`} target="_blank" rel="noopener noreferrer" aria-label="Compartilhar no Facebook">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M14 8V6c0-1 .5-1.5 1.5-1.5H18V1h-3.5C11 1 10 3 10 6v2H7v3.5h3V23h4V11.5h3.4L18 8z" /></svg>
      </a>
      <a href={`https://wa.me/?text=${t}%20${u}`} target="_blank" rel="noopener noreferrer" aria-label="Compartilhar no WhatsApp">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M12 2a10 10 0 00-8.6 15.1L2 22l5-1.3A10 10 0 1012 2z" /></svg>
      </a>
      <a href={`https://pinterest.com/pin/create/button/?url=${u}&media=${encodeURIComponent(image)}&description=${t}`} target="_blank" rel="noopener noreferrer" aria-label="Salvar no Pinterest">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M12 1a11 11 0 00-4 21.2c-.1-.9-.2-2.3 0-3.3l1.3-5.6s-.3-.7-.3-1.7c0-1.6.9-2.8 2.1-2.8 1 0 1.5.7 1.5 1.6 0 1-.6 2.5-1 3.9-.3 1.2.6 2.1 1.7 2.1 2.1 0 3.7-2.2 3.7-5.4 0-2.8-2-4.8-4.9-4.8-3.4 0-5.3 2.5-5.3 5.1 0 1 .4 2.1.9 2.7l.1.4-.3 1.3c0 .2-.2.3-.4.2-1.5-.7-2.4-2.9-2.4-4.6 0-3.8 2.7-7.2 7.9-7.2 4.1 0 7.3 2.9 7.3 6.9 0 4.1-2.6 7.4-6.2 7.4-1.2 0-2.4-.6-2.8-1.4l-.7 2.9c-.3 1-1 2.3-1.5 3.1A11 11 0 1012 1z" /></svg>
      </a>
    </div>
  );
}
