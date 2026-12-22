import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/auth';
import { Page, PageHeader } from '@/components/admin/ui/basic';
import { CouponEditor } from '@/components/admin/coupons/coupons-manager';

export const metadata: Metadata = { title: 'Criar cupom' };

export default async function NewCouponPage() {
  await requireAdmin();
  return (
    <Page>
      <PageHeader back={{ href: "/admin/cupons/", label: "Cupons" }} title="Criar cupom" description="Preencha de cima para baixo. O resumo ao lado mostra como a cliente vai ver." />
      <CouponEditor now={Date.now()} />
    </Page>
  );
}
