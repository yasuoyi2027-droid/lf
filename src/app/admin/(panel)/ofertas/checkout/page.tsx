import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { offerProducts } from '@/lib/offers';
import { productPickerList } from '@/lib/admin/queries/products';
import { Page, PageHeader } from '@/components/admin/ui/basic';
import { BumpsForm } from '@/components/admin/offers/forms';

export const metadata: Metadata = { title: 'Oferta na hora de pagar' };

export default async function BumpsPage() {
  await requireAdmin();
  const { bumps } = (await getSettings()).offers;
  const [products, loaded] = await Promise.all([productPickerList(), offerProducts(bumps.map(b => b.productId))]);
  return (
    <Page>
      <PageHeader back={{ href: '/admin/ofertas/', label: 'Ofertas' }} title="Oferta na hora de pagar" />
      <BumpsForm initial={bumps} products={products} loaded={loaded} />
    </Page>
  );
}
