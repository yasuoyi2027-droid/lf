import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';
import { getCoupon } from '@/lib/admin/queries/coupons';
import { couponStatus } from '@/lib/admin/coupon-utils';
import { Badge, Page, PageHeader } from '@/components/admin/ui/basic';
import { CouponEditor } from '@/components/admin/coupons/coupons-manager';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const id = Number((await params).id);
  const c = Number.isInteger(id) && id > 0 ? await getCoupon(id) : null;
  return { title: c ? `Cupom ${c.code}` : "Cupom" };
}

export default async function CouponPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const c = await getCoupon(id);
  if (!c) notFound();
  const now = Date.now();
  const st = couponStatus(c, now);
  return (
    <Page>
      <PageHeader back={{ href: "/admin/cupons/", label: "Cupons" }} title={c.code} badges={<Badge tone={st.tone}>{st.label}</Badge>} />
      <CouponEditor key={c.id} now={now}
        initial={{ id: c.id, code: c.code, type: c.type as 'percent' | 'fixed' | 'free_shipping', value: c.value, minSubtotalCents: c.minSubtotalCents, maxUses: c.maxUses, startsAt: c.startsAt, endsAt: c.endsAt, isActive: c.isActive }}
        stats={{ usedCount: c.usedCount, paidOrders: c.paidOrders, revenue: c.revenue, discountGiven: c.discountGiven }} />
    </Page>
  );
}
