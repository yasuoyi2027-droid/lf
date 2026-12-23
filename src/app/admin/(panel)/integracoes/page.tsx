import type { Metadata } from 'next';
import { requireOwner } from '@/lib/auth';
import { getIntegrationViews, getPaymentRouting, siteOrigin } from '@/lib/admin/integrations';
import { Page, PageHeader } from '@/components/admin/ui/basic';
import { ViewTabs } from '@/components/admin/ui/controls';
import { IntegrationsBoard, RoutingEditor } from '@/components/admin/integrations/integrations-board';

export const metadata: Metadata = { title: 'Integrações' };

export default async function IntegrationsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireOwner();
  const sp = await searchParams;
  const tab = sp.aba === 'roteamento' ? 'roteamento' : 'todas';
  const views = await getIntegrationViews();
  return (
    <Page width="wide">
      <PageHeader title="Integrações" description="Conecte pagamentos, frete, e-mail e rastreamento de vendas colando as chaves aqui." />
      <div className="mb-5"><ViewTabs current={tab} tabs={[{ value: 'todas', label: 'Integrações', href: '/admin/integracoes/' }, { value: 'roteamento', label: 'Quem recebe cada pagamento', href: '/admin/integracoes/?aba=roteamento' }]} /></div>
      {tab === 'roteamento'
        ? <RoutingEditor views={views} {...await getPaymentRouting()} />
        : <IntegrationsBoard views={views} webhookBase={await siteOrigin()} />}
    </Page>
  );
}
