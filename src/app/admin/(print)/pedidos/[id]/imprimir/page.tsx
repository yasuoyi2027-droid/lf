import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';
import { getOrder } from '@/lib/admin/queries/orders';
import { getSettings } from '@/lib/settings';
import { PrintButton } from '@/components/admin/orders/print-button';
import { PackingSlip } from '@/components/admin/orders/packing-slip';

export const metadata: Metadata = { title: 'Romaneio' };

export default async function PackingSlipPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const [data, settings] = await Promise.all([getOrder(id), getSettings()]);
  if (!data) notFound();
  return (
    <div className="mx-auto max-w-3xl p-6 text-[13px] text-gray-900 sm:p-10 print:p-0">
      <div className="mb-6 flex items-center justify-between print:hidden">
        <p className="text-sm text-gray-500">Pré-visualização do romaneio</p>
        <PrintButton />
      </div>
      <PackingSlip data={data} settings={settings} />
    </div>
  );
}
