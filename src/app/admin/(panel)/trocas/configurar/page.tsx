import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { Page, PageHeader } from '@/components/admin/ui/basic';
import { ExchangeSettingsForm } from '@/components/admin/exchanges/settings-form';

export const metadata: Metadata = { title: 'Regras de troca' };

export default async function ExchangeSettingsPage() {
  await requireAdmin();
  return (
    <Page width="narrow">
      <PageHeader back={{ href: '/admin/trocas/', label: 'Trocas' }} title="Regras de troca" />
      <ExchangeSettingsForm initial={(await getSettings()).exchanges} />
    </Page>
  );
}
