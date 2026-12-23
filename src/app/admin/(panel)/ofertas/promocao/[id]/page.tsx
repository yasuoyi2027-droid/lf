import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { KIT_DEFAULTS } from '@/lib/offers/types';
import type { PromotionInput } from '@/lib/admin/offer-utils';
import { listPromotions, promoCollections } from '@/lib/admin/queries/offers';
import { productPickerList } from '@/lib/admin/queries/products';
import { Page, PageHeader } from '@/components/admin/ui/basic';
import { PromotionEditor } from '@/components/admin/offers/promotion-editor';

export const metadata: Metadata = { title: 'Promoção' };

export default async function PromotionPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ copiar?: string; produto?: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const isNew = id === 'nova';
  const [rows, products, collections, { offers }, sp] = await Promise.all([listPromotions(), productPickerList(), promoCollections(), getSettings(), searchParams]);
  const row = rows.find(p => String(p.id) === id);
  if (!isNew && !row) notFound();
  const { orders, revenue, given, ...initial } = row ?? { orders: 0, revenue: 0, given: 0 };
  // ?copiar= starts from another promotion; ?produto= starts as "3 of this product"
  let draft: Partial<PromotionInput> | undefined;
  const from = isNew ? rows.find(p => String(p.id) === sp.copiar) : undefined;
  if (from) {
    // pictures stay out: deleting one promotion would delete the picture of the other
    const { name, kind, qty, value, scope, collectionIds, productIds, maxTimes, startsAt, endsAt, kit } = from;
    draft = { name: `${name} (cópia)`.slice(0, 60), kind, qty, value, scope, collectionIds, productIds, maxTimes, startsAt, endsAt, kit, isActive: false };
  } else if (isNew && products.some(p => String(p.id) === sp.produto)) draft = { scope: 'products', productIds: [Number(sp.produto)], kit: { ...KIT_DEFAULTS, sameProduct: true } };
  return (
    <Page>
      <PageHeader back={{ href: '/admin/ofertas/', label: 'Ofertas' }} title={row?.name ?? 'Nova promoção'} />
      <PromotionEditor key={id + (sp.copiar ?? '') + (sp.produto ?? '')} draft={draft} others={rows.filter(p => p !== row)} offers={{ bar: offers.bar, stack: offers.stack }} initial={row ? (initial as typeof row) : undefined} stats={row ? { orders, revenue, given } : undefined} products={products} collections={collections} now={Date.now()} />
    </Page>
  );
}
