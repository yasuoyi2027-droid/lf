import type { Metadata } from 'next';
import { BellRing } from 'lucide-react';
import { requireAdmin } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { loadIntegration } from '@/lib/integrations/config';
import { listAlerts } from '@/lib/admin/queries/recovery';
import { Card, EmptyState, Page, PageHeader } from '@/components/admin/ui/basic';
import { ViewTabs } from '@/components/admin/ui/controls';
import { AlertsList } from '@/components/admin/recovery/alerts-list';

export const metadata: Metadata = { title: 'Avise-me quando chegar' };

export default async function AlertsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireAdmin();
  const done = (await searchParams).ver === 'avisadas';
  const [{ groups, waiting, done: doneCount }, s, resend] = await Promise.all([listAlerts(done), getSettings(), loadIntegration('resend')]);
  return (
    <Page>
      <PageHeader title="Avise-me quando chegar" description="Quem quer uma peça esgotada. As mais pedidas são boas para repor primeiro." />
      <Card padded={false}>
        <div className="border-b border-gray-100 px-2 pt-1"><ViewTabs current={done ? 'avisadas' : 'esperando'} tabs={[
          { value: 'esperando', label: 'Esperando', count: waiting, href: '/admin/avise-me/' },
          { value: 'avisadas', label: 'Avisadas', count: doneCount, href: '/admin/avise-me/?ver=avisadas' },
        ]} /></div>
        {groups.length === 0
          ? <EmptyState icon={BellRing} title={done ? 'Ninguém avisado ainda' : 'Ninguém esperando'} description={done ? 'Quem você avisar aparece aqui.' : 'Quando uma peça esgota, a loja mostra o botão "Avise-me". Os pedidos aparecem aqui.'} />
          : <AlertsList groups={groups} done={done} storeName={s.store.name} emailOn={resend.configured} />}
      </Card>
    </Page>
  );
}
