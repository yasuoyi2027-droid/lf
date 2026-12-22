import type { Metadata } from 'next';
import { eq } from 'drizzle-orm';
import { requireAdmin } from '@/lib/auth';
import { agents } from '@/lib/chat';
import { db, schema } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { productPickerList } from '@/lib/admin/queries/products';
import { Page, PageHeader } from '@/components/admin/ui/basic';
import { ChatDesk } from '@/components/admin/chat/chat-desk';

export const metadata: Metadata = { title: 'Atendimento' };

export default async function ChatPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireAdmin({ support: true });
  const [{ chat }, products, team, [row], sp] = await Promise.all([
    getSettings(), productPickerList(), agents(), db.select({ a: schema.adminUsers.chatAvailable }).from(schema.adminUsers).where(eq(schema.adminUsers.id, user.id)), searchParams,
  ]);
  return (
    <Page width="wide">
      <PageHeader title="Atendimento" description="Converse na hora com quem está na sua loja." />
      <ChatDesk me={{ id: user.id, support: user.role === 'support', available: !!row?.a }} enabled={chat.enabled} quickReplies={chat.quickReplies}
        products={products.filter(p => p.status === 'active')} team={team} initialChat={sp.c && /^\d{1,9}$/.test(sp.c) ? Number(sp.c) : null} />
    </Page>
  );
}
