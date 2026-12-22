import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { Page, PageHeader } from '@/components/admin/ui/basic';
import { ChatForm } from '@/components/admin/chat/chat-form';

export const metadata: Metadata = { title: 'Configurar atendimento' };

export default async function ChatSettingsPage() {
  const user = await requireAdmin();
  const s = await getSettings();
  return (
    <Page>
      <PageHeader back={{ href: '/admin/atendimento/', label: 'Atendimento' }} title="Configurar atendimento" description="O botão de conversa da loja e quem responde." />
      <ChatForm initial={s.chat} owner={user.role === 'owner'} assistantOn={s.assistant.enabled} />
    </Page>
  );
}
