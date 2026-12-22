import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getOrderForReview, REVIEWABLE_STATUSES } from '@/lib/reviews';
import { OrderReviewForm } from '@/components/store/Reviews';

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const order = await getOrderForReview((await params).token);
  return { title: order ? 'Avaliar compra' : 'Página não encontrada', robots: { index: false, follow: false } };
}

export default async function RatePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const order = await getOrderForReview(token);
  if (!order) notFound();
  const allowed = (REVIEWABLE_STATUSES as readonly string[]).includes(order.status);
  const first = order.name.split(' ')[0];
  return (
    <>
      <div className="page-head">
        <h1>Avalie sua compra</h1>
        <p className="sub">Olá, {first}! Conte o que achou dos produtos do pedido #{order.number}. Sua opinião ajuda outras clientes.</p>
      </div>
      <div className="rate">
        {!allowed && <div className="alert-warn" style={{ marginTop: 0 }}>Este pedido ainda não foi confirmado. Assim que o pagamento for aprovado você poderá avaliar.</div>}
        {allowed && order.items.length === 0 && <div className="rv-empty">Não há produtos para avaliar neste pedido.</div>}
        {allowed && order.items.map(it => (
          <div className="box rate-item" key={it.productId}>
            <Link className="im" href={`/produtos/${it.handle}/`}>{it.imageUrl && <Image src={it.imageUrl} alt={it.title} fill sizes="90px" />}</Link>
            <div>
              <h3>{it.title}</h3>
              {it.reviewed ? <div className="alert-ok">Você já avaliou este produto. Obrigado!</div> : <OrderReviewForm token={token} productId={it.productId} defaultName={order.name} />}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
