import type { Metadata } from 'next';
import Link from 'next/link';
import { Clock3, ExternalLink, PackageCheck, Paintbrush, PlugZap, Truck } from 'lucide-react';
import { requireAdmin } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { loadIntegration } from '@/lib/integrations/config';
import { TRACK_PAGE, TRACK_TABS, listTracking, type TrackTab } from '@/lib/admin/queries/tracking';
import { Card, EmptyState, Page, PageHeader, btn, cx } from '@/components/admin/ui/basic';
import { Pagination, SearchInput, ViewTabs } from '@/components/admin/ui/controls';
import { SyncButton, TrackingList } from '@/components/admin/orders/tracking-list';

export const metadata: Metadata = { title: 'Rastreios' };

const TAB: Record<TrackTab, { label: string; icon: typeof Truck; title: string; text: string }> = {
  enviar: { label: 'Para enviar', icon: Truck, title: 'Nada para enviar', text: 'Assim que uma cliente pagar, o pedido aparece aqui para você colocar o código.' },
  caminho: { label: 'A caminho', icon: Truck, title: 'Nenhum pedido a caminho', text: 'Os pedidos que você enviar ficam aqui até chegar.' },
  atrasados: { label: 'Atrasados', icon: Clock3, title: 'Nenhum atraso', text: 'Quando um pedido passa do prazo prometido, ele aparece aqui.' },
  entregues: { label: 'Entregues', icon: PackageCheck, title: 'Nenhuma entrega ainda', text: 'Os pedidos que chegaram ficam guardados aqui.' },
};

export default async function TrackingPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireAdmin();
  const sp = await searchParams;
  const tab = TRACK_TABS.find(t => t === sp.ver) ?? 'enviar';
  const q = sp.q ?? '';
  const page = Math.max(1, Number.parseInt(sp.page ?? '1', 10) || 1);
  const [{ rows, total, counts, noCode }, s, me] = await Promise.all([listTracking(tab, q, page), getSettings(), loadIntegration('melhorenvio')]);
  const t = TAB[tab];
  return (
    <Page width="wide">
      <PageHeader title="Rastreios" description="Coloque o código, acompanhe as entregas e avise a cliente."
        actions={<>
          {me.configured && <SyncButton />}
          <a href="/rastreio/" target="_blank" rel="noreferrer" className={btn('secondary')}><ExternalLink className="h-4 w-4" /> Ver página</a>
          <Link href="/admin/editor/?abrir=tracking" className={btn('secondary')}><Paintbrush className="h-4 w-4" /> Editar página</Link>
        </>} />
      {noCode > 0 && tab === 'caminho' && <p className="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-[13px] text-amber-900">{noCode === 1 ? '1 pedido foi enviado sem código' : `${noCode} pedidos foram enviados sem código`}. A cliente não consegue acompanhar até você colocar.</p>}
      <Card padded={false}>
        <div className="flex flex-col gap-2 border-b border-gray-100 px-2 py-1 md:flex-row md:items-center md:justify-between">
          <ViewTabs current={tab} tabs={TRACK_TABS.map(k => ({ value: k, label: TAB[k].label, count: counts[k], href: k === 'enviar' ? '/admin/rastreios/' : `/admin/rastreios/?ver=${k}` }))} />
          <SearchInput placeholder="Número, nome ou código" className="mx-2 mb-2 md:mb-0 md:w-64" />
        </div>
        {!rows.length ? <EmptyState icon={t.icon} title={q ? 'Nada encontrado' : t.title} description={q ? 'Confira o número, o nome ou o código.' : t.text} />
          : <TrackingList key={tab} rows={rows} tab={tab} storeName={s.store.name} now={Date.now()} />}
      </Card>
      {total > TRACK_PAGE && <div className="mt-4"><Pagination page={page} pageSize={TRACK_PAGE} total={total} /></div>}
      {!me.configured && (
        <div className={cx('mt-4 flex items-start gap-3 rounded-xl border border-gray-200/80 bg-white px-4 py-3.5 text-[13px] text-gray-600')}>
          <PlugZap className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" />
          <p>Quer que o código e a entrega se atualizem sozinhos? {user.role === 'owner' ? <Link href="/admin/integracoes/" className="font-medium text-[#5a1f2d] underline">Conecte o Melhor Envio</Link> : 'Peça para a dona da loja conectar o Melhor Envio'}. Sem ele, você cola o código aqui e marca quando chegar.</p>
        </div>
      )}
    </Page>
  );
}
