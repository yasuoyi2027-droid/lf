import type { Metadata } from 'next';
import { Crumbs } from '@/components/store/ListingView';
import { FavoritesList, RecentlyViewed } from '@/components/store/Favorites';

export const metadata: Metadata = { title: 'Favoritos', robots: { index: false } };

export default function FavoritesPage() {
  return (
    <>
      <div className="page-head">
        <Crumbs items={[{ title: 'Início', href: '/' }, { title: 'Favoritos' }]} />
        <h1>Favoritos</h1>
      </div>
      <FavoritesList />
      <RecentlyViewed />
    </>
  );
}
