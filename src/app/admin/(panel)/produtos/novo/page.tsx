import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { collectionChoices } from '@/lib/admin/catalog/queries';
import { productPickerList } from '@/lib/admin/queries/products';
import { ProductEditor } from '@/components/admin/catalog/product-editor';

export const metadata: Metadata = { title: 'Adicionar produto' };

export default async function NewProductPage() {
  await requireAdmin();
  const [cols, settings, products] = await Promise.all([collectionChoices(), getSettings(), productPickerList()]);
  return (
    <ProductEditor collections={cols} products={products} storeName={settings.store.name} initial={{
      title: '', handle: '', descriptionHtml: '', status: 'active', vendor: null, tags: [], seoTitle: null, seoDescription: null,
      weightGrams: null, heightCm: null, widthCm: null, lengthCm: null, videoUrl: null, lookIds: [], collectionIds: [], options: [], images: [],
      variants: [{ optionValues: [], sku: null, priceCents: 0, compareAtCents: null, stock: 0, trackStock: true, weightGrams: null, imageUrl: null }],
    }} />
  );
}
