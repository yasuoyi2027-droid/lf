import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/auth';
import { productPickerList } from '@/lib/admin/queries/products';
import { Page, PageHeader } from '@/components/admin/ui/basic';
import { ReviewImport } from '@/components/admin/reviews/review-import';

export const metadata: Metadata = { title: 'Importar avaliações' };

export default async function ImportReviewsPage() {
  await requireAdmin();
  return (
    <Page>
      <PageHeader back={{ href: '/admin/avaliacoes/', label: 'Avaliações' }} title="Importar avaliações" description="Traga as avaliações que o fornecedor recebeu nas mesmas peças." />
      <ReviewImport products={await productPickerList()} />
    </Page>
  );
}
