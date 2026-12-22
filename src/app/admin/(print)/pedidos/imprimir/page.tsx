import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';
import { getOrder } from '@/lib/admin/queries/orders';
import { getSettings } from '@/lib/settings';
import { PrintButton } from '@/components/admin/orders/print-button';
import { PackingSlip } from '@/components/admin/orders/packing-slip';

export const metadata: Metadata = { title: 'Romaneios' };

/** Several packing slips at once (bulk action in the orders list): /admin/pedidos/imprimir/?ids=1,2,3 */
export default async function BulkPackingSlips({ searchParams }: { searchParams: Promise<{ ids?: string }> }) {
  await requireAdmin();
  const ids = [...new Set(((await searchParams).ids ?? '').split(',').map(Number).filter(n => Number.isInteger(n) && n > 0))].slice(0, 100);
  if (!ids.length) notFound();
  const [all, settings] = await Promise.all([Promise.all(ids.map(getOrder)), getSettings()]);
  const list = all.filter(d => d != null);
  if (!list.length) notFound();
  return (
    <div className="mx-auto max-w-3xl p-6 text-[13px] text-gray-900 sm:p-10 print:p-0">
      <div className="mb-6 flex items-center justify-between print:hidden">
        <p className="text-sm text-gray-500">{list.length} {list.length === 1 ? 'romaneio' : 'romaneios'} · um por página na impressão</p>
        <PrintButton />
      </div>
      <div className="space-y-16 print:space-y-0">
        {list.map(d => <PackingSlip key={d.order.id} data={d} settings={settings} />)}
      </div>
    </div>
  );
}
