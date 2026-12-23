import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Tag } from 'lucide-react';
import { eq } from 'drizzle-orm';
import { db, schema } from '@/lib/db';
import { promoLive, promoProductIds, type PromotionRow } from '@/lib/offers';
import { getSettings } from '@/lib/settings';
import { getStoreTheme } from '@/lib/theme/store';
import { ListingView, type SearchParams } from '@/components/store/ListingView';
import { brasiliaDate } from '@/lib/offers/types';

// Page of one promotion ("Leve 3 por…"): only the pieces that count for it.
type Params = { params: Promise<{ id: string }>; searchParams: Promise<SearchParams> };

async function load(idRaw: string): Promise<PromotionRow | null> {
  if (!/^\d{1,9}$/.test(idRaw)) return null;
  const [p] = await db.select().from(schema.promotions).where(eq(schema.promotions.id, Number(idRaw))).limit(1);
  return p ?? null;
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const p = await load((await params).id);
  // offers come and go: not worth a search result
  return p && promoLive(p) ? { title: p.name, description: `${p.name}. O desconto entra sozinho no carrinho.`, robots: { index: false, follow: true } } : { title: 'Oferta encerrada', robots: { index: false } };
}

export default async function OfferPage({ params, searchParams }: Params) {
  const p = await load((await params).id);
  const { preview } = await getStoreTheme(); // the admin can look at an offer that is still turned off
  if (!p || (!promoLive(p) && !preview)) notFound();
  const [ids, { offers }] = await Promise.all([promoProductIds(p), getSettings()]);
  const same = offers.kits[p.id]?.sameProduct;
  return (
    <ListingView sp={await searchParams} title={p.name} crumbs={[{ title: 'Início', href: '/' }, { title: p.name }]}
      base={ids ? { productIds: ids } : {}} categories={[]}
      description={`${same ? `Leve ${p.qty} peças do mesmo produto` : 'Escolha as peças e coloque no carrinho'}: o desconto entra sozinho.${p.endsAt ? ` Válido até ${brasiliaDate(p.endsAt)}.` : ''}`}
      emptyText="As peças desta oferta acabaram." banner={{ url: p.bannerUrl, mobileUrl: p.bannerMobileUrl, link: null }} forceBanner
      badge={<span className="mb-2 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-bold" style={{ background: 'var(--action)', color: '#fff' }}><Tag className="size-3.5" aria-hidden />Promoção</span>} />
  );
}
