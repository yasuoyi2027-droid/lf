import type { Metadata } from 'next';
import Link from 'next/link';
import { FolderPlus, Plus } from 'lucide-react';
import { requireAdmin } from '@/lib/auth';
import { collectionsOverview } from '@/lib/admin/catalog/queries';
import { Card, btn } from '@/components/admin/ui/basic';
import { CollectionsList } from '@/components/admin/catalog/collections-list';

export const metadata: Metadata = { title: 'Coleções' };

export default async function CollectionsPage() {
  await requireAdmin();
  const rows = await collectionsOverview();
  return (
    <>
      <div className="mb-5 flex flex-col gap-3 sm:mb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900">Coleções</h1>
          <p className="mt-1 max-w-xl text-sm text-gray-500">São as categorias da sua loja (ex.: Vestidos, Promoções). Elas viram o menu que a cliente vê.</p>
        </div>
        <Link href="/admin/colecoes/nova/" className={btn('primary') + ' !h-11 !px-5 text-[15px]'}><Plus className="h-5 w-5" /> Criar coleção</Link>
      </div>
      <Card padded={false} className="overflow-hidden">
        {rows.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-16 text-center">
            <div className="relative mb-6 h-28 w-40" aria-hidden>
              <span className="absolute left-2 top-4 h-24 w-20 -rotate-6 rounded-xl bg-[#dcaeb5]/40 shadow-sm" />
              <span className="absolute right-2 top-4 h-24 w-20 rotate-6 rounded-xl bg-[#f29fce]/30 shadow-sm" />
              <span className="absolute left-1/2 top-0 grid h-28 w-24 -translate-x-1/2 place-items-center rounded-xl bg-white shadow-md ring-1 ring-gray-200"><FolderPlus className="h-9 w-9 text-[#7a2e3f]" strokeWidth={1.5} /></span>
            </div>
            <h2 className="text-lg font-semibold text-gray-900">Organize seus produtos em coleções</h2>
            <p className="mt-1 max-w-sm text-sm text-gray-500">Crie coleções como “Vestidos” ou “Promoções” para a cliente achar tudo fácil no menu da loja.</p>
            <Link href="/admin/colecoes/nova/" className={btn('primary') + ' mt-6 !h-11 !px-5 text-[15px]'}><Plus className="h-5 w-5" /> Criar coleção</Link>
          </div>
        ) : <CollectionsList rows={rows} />}
      </Card>
    </>
  );
}
