import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { getProduct, productPickerList } from '@/lib/admin/queries/products';
import { listPromotions, promoCollections } from '@/lib/admin/queries/offers';
import { collectionChoices } from '@/lib/admin/catalog/queries';
import { ProductEditor, type EditorProduct } from '@/components/admin/catalog/product-editor';

export const metadata: Metadata = { title: 'Editar produto' };

export default async function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const [data, cols, settings, products, promos, groups] = await Promise.all([getProduct(id), collectionChoices(), getSettings(), productPickerList(), listPromotions(), promoCollections()]);
  if (!data) notFound();
  const { product: p, options, variants, images } = data;
  const initial: EditorProduct = {
    id: p.id, title: p.title, handle: p.handle, descriptionHtml: p.descriptionHtml ?? '', status: p.status, vendor: p.vendor, tags: p.tags,
    seoTitle: p.seoTitle, seoDescription: p.seoDescription, weightGrams: p.weightGrams, heightCm: p.heightCm, widthCm: p.widthCm, lengthCm: p.lengthCm, videoUrl: p.videoUrl, lookIds: p.lookIds,
    collectionIds: data.collectionIds,
    options: options.map(o => ({ key: String(o.id), name: o.name, values: o.values })),
    images: images.map(i => ({ key: String(i.id), id: i.id, url: i.url, alt: i.alt, width: i.width, height: i.height })),
    variants: variants.map(v => ({
      id: v.id, optionValues: v.optionValues, sku: v.sku, priceCents: v.priceCents, compareAtCents: v.compareAtCents, stock: v.stock, trackStock: v.trackStock,
      weightGrams: v.weightGrams, imageUrl: v.imagePosition ? images[v.imagePosition - 1]?.url ?? null : null,
    })),
  };
  if (!initial.variants.length) initial.variants.push({ optionValues: [], sku: null, priceCents: 0, compareAtCents: null, stock: 0, trackStock: true, weightGrams: null, imageUrl: null });
  const offers = promos.filter(o => o.scope === 'all' || (o.scope === 'products' ? o.productIds.includes(id) : groups.some(g => o.collectionIds.includes(g.id) && g.productIds.includes(id))))
    .map(o => ({ id: o.id, name: o.name, on: o.isActive, where: o.scope === 'all' ? 'Loja toda' : o.scope === 'collections' ? 'Coleção' : o.kit.sameProduct ? 'Do mesmo produto' : 'Produtos escolhidos' }));
  return <ProductEditor offers={offers} initial={initial} collections={cols} products={products.filter(x => x.id !== p.id)} storeName={settings.store.name} />;
}
