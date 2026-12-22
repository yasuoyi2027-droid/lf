import type { Metadata } from 'next';
import { requireOwner } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { Page, PageHeader } from '@/components/admin/ui/basic';
import { PaymentsForm } from '@/components/admin/settings/settings-forms';

export const metadata: Metadata = { title: 'Pagamentos' };

export default async function PaymentsSettingsPage() {
  await requireOwner();
  const s = await getSettings();
  return (
    <Page width="narrow">
      <PageHeader back={{ href: '/admin/configuracoes/', label: 'Configurações' }} title="Pagamentos" description="Como a cliente pode pagar: Pix, cartão e boleto." />
      <PaymentsForm initial={s.payments} />
    </Page>
  );
}
