import type { Metadata } from 'next';
import { getSettings } from '@/lib/settings';
import { collectionUrl, getCollectionTree, hasProducts } from '@/lib/catalog';
import { ListingView, type SearchParams } from '@/components/store/ListingView';

export async function generateMetadata(): Promise<Metadata> {
  const s = await getSettings();
  return { title: 'Produtos', description: s.texts.productsDescription || undefined, alternates: { canonical: '/produtos/' } };
}

export default async function ProductsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [sp, s, tree] = await Promise.all([searchParams, getSettings(), getCollectionTree()]);
  const categories = await Promise.all(tree.roots.filter(hasProducts).map(async c => ({ title: c.title, href: await collectionUrl(c), on: false })));
  return (
    <ListingView sp={sp} title="Produtos" description={s.texts.productsDescription} crumbs={[{ title: 'Início', href: '/' }, { title: 'Produtos' }]}
      base={{}} categories={categories} />
  );
}
