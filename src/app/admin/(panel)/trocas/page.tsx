import type { Metadata } from 'next';
import Link from 'next/link';
import { RefreshCcw, Settings2 } from 'lucide-react';
import { requireAdmin } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { loadIntegration } from '@/lib/integrations/config';
import { EXCHANGE_TABS, listExchanges, type ExchangeTab } from '@/lib/exchanges';
import { Card, EmptyState, Page, PageHeader, btn } from '@/components/admin/ui/basic';
import { ViewTabs } from '@/components/admin/ui/controls';
import { ExchangeCard } from '@/components/admin/exchanges/exchange-card';

export const metadata: Metadata = { title: 'Trocas' };
const EMPTY: Record<ExchangeTab, [string, string]> = {
  requested: ['Nenhuma troca para responder', 'Quando uma cliente pedir troca ou devolução na loja, aparece aqui.'],
  approved: ['Nenhuma peça a caminho', 'Depois que você aprova, o pedido fica aqui até a peça chegar.'],
  received: ['Nada para finalizar', 'As peças que já chegaram ficam aqui até você mandar a nova ou devolver o dinheiro.'],
  closed: ['Nenhuma troca encerrada', 'As finalizadas, recusadas e canceladas aparecem aqui.'],
};

export default async function ExchangesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireAdmin();
  const q = (await searchParams).ver;
  const tab: ExchangeTab = q && q in EXCHANGE_TABS ? (q as ExchangeTab) : 'requested';
  const [{ rows, counts }, s, resend] = await Promise.all([listExchanges(tab), getSettings(), loadIntegration('resend')]);
  return (
    <Page>
      <PageHeader title="Trocas" description="Pedidos de troca, devolução e defeito feitos pela loja." actions={<Link href="/admin/trocas/configurar/" className={btn('secondary')}><Settings2 className="h-4 w-4" /> Regras</Link>} />
      {!s.exchanges.enabled && <Card className="mb-4 border-amber-200 bg-amber-50 text-sm text-amber-900">As trocas pelo site estão desligadas. <Link href="/admin/trocas/configurar/" className="font-semibold underline">Ligar</Link></Card>}
      <Card padded={false}>
        <div className="border-b border-gray-100 px-2 pt-1"><ViewTabs current={tab} tabs={(Object.keys(EXCHANGE_TABS) as ExchangeTab[]).map(t => ({ value: t, label: EXCHANGE_TABS[t], count: counts[t], href: t === 'requested' ? '/admin/trocas/' : `/admin/trocas/?ver=${t}` }))} /></div>
        {rows.length === 0 ? <EmptyState icon={RefreshCcw} title={EMPTY[tab][0]} description={EMPTY[tab][1]} />
          : <div className="divide-y divide-gray-100">{rows.map(r => <ExchangeCard key={`${r.x.id}-${r.x.status}`} row={r} emailOn={resend.configured} storeName={s.store.name} />)}</div>}
      </Card>
    </Page>
  );
}
