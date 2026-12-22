import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';
import { listPromotions, promoCollections } from '@/lib/admin/queries/offers';
import { productPickerList } from '@/lib/admin/queries/products';
import { Page, PageHeader } from '@/components/admin/ui/basic';
import { PromotionEditor } from '@/components/admin/offers/promotion-editor';

export const metadata: Metadata = { title: 'Promoção' };

export default async function PromotionPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const isNew = id === 'nova';
  const [rows, products, collections] = await Promise.all([isNew ? [] : listPromotions(), productPickerList(), promoCollections()]);
  const row = rows.find(p => String(p.id) === id);
  if (!isNew && !row) notFound();
  const { orders, revenue, given, ...initial } = row ?? { orders: 0, revenue: 0, given: 0 };
  return (
    <Page>
      <PageHeader back={{ href: '/admin/ofertas/', label: 'Ofertas' }} title={row?.name ?? 'Nova promoção'} />
      <PromotionEditor key={id} initial={row ? (initial as typeof row) : undefined} stats={row ? { orders, revenue, given } : undefined} products={products} collections={collections} now={Date.now()} />
    </Page>
  );
}
