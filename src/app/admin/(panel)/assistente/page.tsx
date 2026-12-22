import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { Page, PageHeader } from '@/components/admin/ui/basic';
import { AssistantForm } from '@/components/admin/offers/assistant-form';

export const metadata: Metadata = { title: 'Assistente' };

export default async function AssistantPage() {
  await requireAdmin();
  const s = await getSettings();
  return (
    <Page>
      <PageHeader title="Assistente" description="Responde as dúvidas das clientes na loja, a qualquer hora." />
      <AssistantForm initial={s.assistant} hasWhatsapp={!!s.contact.whatsapp} />
    </Page>
  );
}
