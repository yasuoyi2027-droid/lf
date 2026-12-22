import type { Metadata } from 'next';
import { requireOwner } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { getIntegrationViews } from '@/lib/admin/integrations';
import { Page, PageHeader } from '@/components/admin/ui/basic';
import { ShippingForm } from '@/components/admin/settings/settings-forms';

export const metadata: Metadata = { title: 'Frete e entrega' };

export default async function ShippingSettingsPage() {
  await requireOwner();
  const [s, views] = await Promise.all([getSettings(), getIntegrationViews()]);
  return (
    <Page width="narrow">
      <PageHeader back={{ href: '/admin/configuracoes/', label: 'Configurações' }} title="Frete e entrega" description="Quanto custa a entrega e em quanto tempo chega." />
      <ShippingForm initial={s.shipping} melhorEnvio={views.find(v => v.id === 'melhorenvio')?.status ?? 'not_configured'} />
    </Page>
  );
}
