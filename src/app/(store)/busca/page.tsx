import type { Metadata } from 'next';
import { collectionUrl, getCollectionTree, hasProducts } from '@/lib/catalog';
import { ListingView, type SearchParams } from '@/components/store/ListingView';

export async function generateMetadata({ searchParams }: { searchParams: Promise<SearchParams> }): Promise<Metadata> {
  const q = String((await searchParams).q ?? '').slice(0, 80);
  return { title: q ? `Busca: ${q}` : 'Busca', robots: { index: false, follow: true } };
}

export default async function SearchPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [sp, tree] = await Promise.all([searchParams, getCollectionTree()]);
  const q = String(Array.isArray(sp.q) ? sp.q[0] : sp.q ?? '').trim().slice(0, 80);
  const categories = await Promise.all(tree.roots.filter(hasProducts).map(async c => ({ title: c.title, href: await collectionUrl(c), on: false })));
  return (
    <ListingView sp={sp} title="Resultados da busca" description={q ? `“${q}”` : 'Digite o que você procura na busca acima.'}
      crumbs={[{ title: 'Início', href: '/' }, { title: 'Busca' }]} base={q ? { q } : { collectionIds: [] }} categories={categories}
      emptyText={q ? `Nenhum produto encontrado para “${q}”. Tente outra palavra.` : 'Digite o que você procura na busca acima.'} />
  );
}
