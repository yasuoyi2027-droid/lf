import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { sampleOfferProducts } from '@/lib/admin/queries/offers';
import { productPickerList } from '@/lib/admin/queries/products';
import { Page, PageHeader } from '@/components/admin/ui/basic';
import { RecsForm } from '@/components/admin/offers/forms';

export const metadata: Metadata = { title: 'Sugestões no carrinho' };

export default async function RecsPage() {
  await requireAdmin();
  const { recs } = (await getSettings()).offers;
  const [products, sample] = await Promise.all([productPickerList(), sampleOfferProducts(recs.mode === 'manual' ? recs.productIds : [])]);
  return (
    <Page>
      <PageHeader back={{ href: '/admin/ofertas/', label: 'Ofertas' }} title="Sugestões no carrinho" />
      <RecsForm initial={recs} products={products} sample={sample} />
    </Page>
  );
}
