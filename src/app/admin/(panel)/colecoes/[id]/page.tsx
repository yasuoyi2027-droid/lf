import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { eq } from 'drizzle-orm';
import { requireAdmin } from '@/lib/auth';
import { db, schema } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { catalogProducts, collectionChoices, collectionProductIds, collectionsOverview } from '@/lib/admin/catalog/queries';
import { normalizeSort } from '@/lib/admin/catalog/sort';
import { CollectionEditor, type CollectionState } from '@/components/admin/catalog/collection-editor';

export const metadata: Metadata = { title: 'Coleção' };

export default async function CollectionPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const raw = (await params).id;
  const isNew = raw === 'nova';
  const id = Number(raw);
  if (!isNew && (!Number.isInteger(id) || id <= 0)) notFound();
  const [tree, choices, products, settings] = await Promise.all([collectionsOverview(), collectionChoices(), catalogProducts(), getSettings()]);

  let initial: CollectionState = {
    title: '', handle: '', descriptionHtml: '', parentId: null, imageUrl: null, bannerUrl: null, bannerMobileUrl: null, bannerLink: null, seoTitle: null, seoDescription: null, sort: 'user', isVisible: true, productIds: [],
  };
  if (!isNew) {
    const [col] = await db.select().from(schema.collections).where(eq(schema.collections.id, id));
    if (!col) notFound();
    initial = {
      id: col.id, title: col.title, handle: col.handle, descriptionHtml: col.descriptionHtml ?? '', parentId: col.parentId, imageUrl: col.imageUrl,
      bannerUrl: col.bannerUrl, bannerMobileUrl: col.bannerMobileUrl, bannerLink: col.bannerLink,
      seoTitle: col.seoTitle, seoDescription: col.seoDescription, sort: normalizeSort(col.defaultSort), isVisible: col.isVisible,
      productIds: await collectionProductIds(col.id),
    };
  }
  return (
    <CollectionEditor initial={initial} tree={tree} choices={choices} products={products} storeName={settings.store.name}
      hasChildren={!isNew && tree.some(t => t.parentId === id)} />
  );
}
