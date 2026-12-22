import type { Metadata } from 'next';
import { requireOwner } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { Page, PageHeader } from '@/components/admin/ui/basic';
import { GoogleVisibility, StoreSettings } from '@/components/admin/settings/settings-forms';

export const metadata: Metadata = { title: 'Dados da loja' };

export default async function StoreSettingsPage() {
  await requireOwner();
  const s = await getSettings();
  return (
    <Page width="narrow">
      <PageHeader back={{ href: '/admin/configuracoes/', label: 'Configurações' }} title="Dados da loja" description="Nome, endereço do site e como as clientes falam com você." />
      <StoreSettings store={{ name: s.store.name, domain: s.store.domain, legalFooter: s.store.legalFooter }} contact={s.contact} />
      <GoogleVisibility visible={!s.seo.hideFromGoogle} />
    </Page>
  );
}
