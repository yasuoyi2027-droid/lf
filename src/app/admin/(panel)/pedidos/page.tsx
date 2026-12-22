import type { Metadata } from 'next';
import { Download } from 'lucide-react';
import { requireAdmin } from '@/lib/auth';
import { listOrders, ORDER_VIEWS, PAGE_SIZE, type OrderFilters } from '@/lib/admin/queries/orders';
import { Card, Page, PageHeader, btn } from '@/components/admin/ui/basic';
import { ViewTabs } from '@/components/admin/ui/controls';
import { OrdersTable, OrdersToolbar } from '@/components/admin/orders/orders-index';
import { EmailWarning } from '@/components/admin/email-warning';

export const metadata: Metadata = { title: 'Pedidos' };

export default async function OrdersPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireAdmin();
  const f = (await searchParams) as OrderFilters;
  const view = f.view && f.view in ORDER_VIEWS ? f.view : 'todos';
  const { rows, total, page, statusCounts } = await listOrders({ ...f, view });
  const count = (v: string) => {
    const st = ORDER_VIEWS[v].statuses;
    return st ? st.reduce((s, x) => s + (statusCounts[x] ?? 0), 0) : Object.values(statusCounts).reduce((a, b) => a + b, 0);
  };
  const qs = new URLSearchParams(Object.entries({ ...f, view }).filter(([k, v]) => v && k !== 'page') as [string, string][]).toString();
  const filtered = !!(f.q || f.pay || f.method || f.de || f.ate || f.status || f.origem);

  return (
    <Page width="wide">
      <PageHeader title="Pedidos" description="Tudo o que foi comprado na loja. Clique num pedido para ver os detalhes e enviar."
        actions={user.role === 'owner' ? <a href={`/admin/exportar/pedidos/${qs ? '?' + qs : ''}`} className={btn('secondary')}><Download className="h-4 w-4" /> Baixar planilha</a> : undefined} />
      <EmailWarning isOwner={user.role === 'owner'} />
      <Card padded={false}>
        <div className="border-b border-gray-100 px-2 pt-1">
          <ViewTabs current={view} tabs={Object.entries(ORDER_VIEWS).map(([value, v]) => ({
            value, label: v.label, count: value === 'todos' ? undefined : count(value), href: value === 'todos' ? '/admin/pedidos/' : `/admin/pedidos/?view=${value}`,
          }))} />
        </div>
        <OrdersToolbar />
        <OrdersTable filtered={filtered} page={page} pageSize={PAGE_SIZE} total={total} rows={rows.map(r => ({
          id: r.id, number: r.number, name: r.name, email: r.email, createdAt: r.createdAt.toISOString(), status: r.status, paymentStatus: r.paymentStatus,
          paymentMethod: r.paymentMethod, totalCents: r.totalCents, items: Number(r.items), source: r.utm?.source ?? null, medium: r.utm?.medium ?? null, trackingCode: r.trackingCode,
        }))} />
      </Card>
      <p className="mt-3 hidden text-center text-xs text-gray-400 md:block">Dica: use <b className="font-medium text-gray-500">J</b> e <b className="font-medium text-gray-500">K</b> para andar na lista, <b className="font-medium text-gray-500">X</b> para selecionar e <b className="font-medium text-gray-500">Enter</b> para abrir.</p>
    </Page>
  );
}
