import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { sampleOfferProducts } from '@/lib/admin/queries/offers';
import { productPickerList } from '@/lib/admin/queries/products';
import { Page, PageHeader } from '@/components/admin/ui/basic';
import { ThanksForm } from '@/components/admin/offers/forms';

export const metadata: Metadata = { title: 'Cupom para voltar' };

export default async function ThanksPage() {
  await requireAdmin();
  const { thanks } = (await getSettings()).offers;
  const [products, sample] = await Promise.all([productPickerList(), sampleOfferProducts(thanks.mode === 'manual' ? thanks.productIds : [])]);
  return (
    <Page>
      <PageHeader back={{ href: '/admin/ofertas/', label: 'Ofertas' }} title="Cupom para voltar" description="Página de obrigado, depois do pagamento." />
      <ThanksForm initial={thanks} products={products} sample={sample} now={Date.now()} />
    </Page>
  );
}
