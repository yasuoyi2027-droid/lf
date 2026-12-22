import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { Page, PageHeader } from '@/components/admin/ui/basic';
import { BarForm } from '@/components/admin/offers/forms';

export const metadata: Metadata = { title: 'Barra de prêmios' };

export default async function BarPage() {
  await requireAdmin();
  const s = await getSettings();
  return (
    <Page>
      <PageHeader back={{ href: '/admin/ofertas/', label: 'Ofertas' }} title="Barra de prêmios" />
      <BarForm initial={s.offers.bar} freeShipping={s.shipping.freeShippingMinCents} />
    </Page>
  );
}
