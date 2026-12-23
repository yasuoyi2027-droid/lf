import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { requireAdmin } from '@/lib/auth';
import { BULK_MAX } from '@/lib/admin/catalog/bulk';
import { bulkProducts, filteredProductIds } from '@/lib/admin/catalog/queries';
import { BulkEditor } from '@/components/admin/catalog/bulk-editor';
import { ProductsEmpty } from '@/components/admin/catalog/products-list';

export const metadata: Metadata = { title: 'Editar em massa' };

export default async function BulkEditPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireAdmin();
  const sp = await searchParams;
  // A filter becomes a fixed list of ids: otherwise a product would leave the screen when saved ("Esgotados", for example).
  if (sp.ids === undefined) redirect(`/admin/produtos/em-massa/?ids=${(await filteredProductIds(sp)).join(',')}`);
  const ids = [...new Set(String(sp.ids).split(',').map(Number).filter(n => Number.isInteger(n) && n > 0 && n < 2 ** 31))].slice(0, BULK_MAX);
  const products = await bulkProducts(ids);
  return (
    <>
      <div className="mb-5">
        <Link href="/admin/produtos/" className="mb-2 inline-flex items-center gap-1.5 text-sm font-medium text-gray-500 hover:text-gray-900"><ArrowLeft className="h-4 w-4" /> Produtos</Link>
        <h1 className="text-2xl font-semibold tracking-tight text-gray-900">Editar em massa</h1>
        <p className="mt-1 text-sm text-gray-500">Mude todos de uma vez ou um por um na tabela. Só vale na loja depois de Salvar.
          {ids.length === BULK_MAX && ` Mostrando os primeiros ${BULK_MAX} produtos.`}</p>
      </div>
      {products.length ? <BulkEditor key={ids.join()} products={products} /> : <ProductsEmpty filtered />}
    </>
  );
}
