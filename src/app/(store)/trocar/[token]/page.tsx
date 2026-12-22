import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Crumbs } from '@/components/store/ListingView';
import { ExchangeForm } from '@/components/store/Exchange';
import { exchangePage } from '@/lib/exchanges';

export const metadata: Metadata = { title: 'Trocar ou devolver', robots: { index: false, follow: false } };

export default async function ExchangePage({ params }: { params: Promise<{ token: string }> }) {
  const d = await exchangePage((await params).token);
  if (!d) notFound();
  return (
    <>
      <div className="page-head">
        <Crumbs items={[{ title: 'Início', href: '/' }, { title: 'Trocar ou devolver', href: '/trocar/' }, { title: `Pedido #${d.order.number}` }]} />
        <h1>Trocar ou devolver</h1>
        <p className="sub">Pedido #{d.order.number}</p>
      </div>
      <ExchangeForm data={d} />
    </>
  );
}
