import type { Metadata } from 'next';
import Link from 'next/link';
import { Plus, TableProperties } from 'lucide-react';
import { requireAdmin } from '@/lib/auth';
import { collectionChoices, productsList, PRODUCTS_PER_PAGE } from '@/lib/admin/catalog/queries';
import { Card, btn } from '@/components/admin/ui/basic';
import { Pagination } from '@/components/admin/ui/controls';
import { ProductsEmpty, ProductsList, ProductsToolbar } from '@/components/admin/catalog/products-list';

export const metadata: Metadata = { title: 'Produtos' };

export default async function ProductsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireAdmin();
  const sp = await searchParams;
  const [{ rows, tab, tabCounts, total, page }, collections] = await Promise.all([productsList(sp), collectionChoices()]);
  const filtered = !!(sp.q || sp.col || (sp.tab && sp.tab !== 'all'));
  const qs = new URLSearchParams(Object.entries({ q: sp.q, tab: sp.tab, col: sp.col }).filter((e): e is [string, string] => !!e[1])).toString();
  const allHref = `/admin/produtos/em-massa/${qs ? `?${qs}` : ''}`;
  return (
    <>
      <div className="mb-5 flex flex-col gap-3 sm:mb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900">Produtos</h1>
          <p className="mt-1 text-sm text-gray-500">Tudo o que você vende. Clique no preço ou no estoque para mudar na hora.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {total > 0 && <Link href={allHref} className={btn() + ' !h-11 flex-1 !px-4 text-[15px]'}><TableProperties className="h-5 w-5" /> Editar em massa</Link>}
          <Link href="/admin/produtos/novo/" className={btn('primary') + ' !h-11 flex-1 !px-4 text-[15px]'}><Plus className="h-5 w-5" /> Adicionar produto</Link>
        </div>
      </div>
      <Card padded={false}>
        <ProductsToolbar tab={tab} counts={tabCounts} collections={collections} />
        {rows.length === 0 ? <ProductsEmpty filtered={filtered} /> : (
          <>
            <ProductsList rows={rows} collections={collections} total={total} allHref={allHref} />
            {total > PRODUCTS_PER_PAGE && <Pagination page={page} pageSize={PRODUCTS_PER_PAGE} total={total} />}
          </>
        )}
      </Card>
    </>
  );
}
