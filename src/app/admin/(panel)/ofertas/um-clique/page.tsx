import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { offerProducts } from '@/lib/offers';
import { resolveGateway } from '@/lib/payments';
import { productPickerList } from '@/lib/admin/queries/products';
import { Page, PageHeader } from '@/components/admin/ui/basic';
import { UpsellForm } from '@/components/admin/offers/upsell-form';

export const metadata: Metadata = { title: 'Compra em 1 clique' };

export default async function UpsellPage() {
  await requireAdmin();
  const s = await getSettings();
  const { upsell } = s.offers;
  const [products, loaded, gateway] = await Promise.all([productPickerList(), offerProducts(upsell.items.map(i => i.productId)), resolveGateway('pix')]);
  return (
    <Page>
      <PageHeader back={{ href: '/admin/ofertas/', label: 'Ofertas' }} title="Compra em 1 clique" description="Uma página só da oferta, entre o pagamento e o obrigado." />
      <UpsellForm initial={{ ...upsell, declineLabel: upsell.declineLabel || 'NÃO QUERO' }} products={products} loaded={loaded} now={Date.now()} pixReady={!!gateway && s.payments.methods.includes('pix')} />
    </Page>
  );
}
