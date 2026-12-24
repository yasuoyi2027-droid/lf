import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PurchaseBeacon } from '@/components/checkout/PurchaseBeacon';
import { PURCHASE_PATHS } from '@/lib/tracking/url';

// Opened inside the order page (/pedido/<token>/), hidden: the ad pixels read the address of the page they run in, and that
// one has the secret token of the order. Here they see /compra/pix-gerado/ or /compra/aprovada/ and nothing else.
export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Compra', robots: { index: false, follow: false } };

export default async function PurchasePage({ params }: { params: Promise<{ etapa: string }> }) {
  const { etapa } = await params;
  if (!Object.values<string>(PURCHASE_PATHS).includes(`/compra/${etapa}/`)) notFound();
  return <PurchaseBeacon />;
}
