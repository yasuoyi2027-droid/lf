import { getIntegrationViews } from '@/lib/admin/integrations';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Clock, Globe, Mail, MapPin, MessageCircle, MousePointerClick, Package, Smartphone, Truck } from 'lucide-react';
import { eq } from 'drizzle-orm';
import { requireAdmin } from '@/lib/auth';
import { db, schema } from '@/lib/db';
import { customerOrderCount, getOrder, orderJourney, orderNeighbors, sameBox } from '@/lib/admin/queries/orders';
import { decrypt, maskCpf } from '@/lib/crypto';
import { brl } from '@/lib/money';
import { PAYMENT_METHOD, fmtDateTime, fmtRelative } from '@/lib/admin/format';
import { fulfillmentOf, paymentOf } from '@/lib/admin/order-status';
import { Avatar, Badge, Card, CardTitle, DL, Layout, Page, PageHeader } from '@/components/admin/ui/basic';
import { CopyButton } from '@/components/admin/ui/controls';
import { AdminNoteCard, CpfReveal, FulfillmentActions, OrderHeaderActions, TagsCard, Timeline } from '@/components/admin/orders/order-detail';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  // The tab must show the order number the owner knows (#1002), not the internal id.
  const id = Number((await params).id);
  const [row] = Number.isInteger(id) && id > 0 ? await db.select({ number: schema.orders.number }).from(schema.orders).where(eq(schema.orders.id, id)).limit(1) : [];
  return { title: row ? `Pedido #${row.number}` : 'Pedido' };
}

const PROVIDER_LABEL: Record<string, string> = {
  simulated: 'Simulado (teste)', mercadopago: 'Mercado Pago', appmax: 'Appmax', paradisepag: 'Paradise Pag', atomicfypag: 'AtomicfyPag', ironpay: 'IronPay', beehive: 'Beehive',
};

// Gateway codes ("accredited", "cc_rejected_…") mean nothing to the owner: show a short sentence, hide the obvious one.
function paymentDetail(detail: string | undefined | null): string | null {
  if (!detail || detail === 'accredited') return null;
  if (detail.startsWith('pending')) return 'Aguardando confirmação';
  if (detail === 'expired') return 'O prazo de pagamento expirou';
  if (detail === 'by_payer' || detail === 'by_collector') return 'Pagamento cancelado';
  if (detail.startsWith('cc_rejected') || detail.startsWith('rejected')) {
    const why: Record<string, string> = {
      cc_rejected_insufficient_amount: 'sem limite no cartão', cc_rejected_bad_filled_security_code: 'código de segurança errado',
      cc_rejected_bad_filled_date: 'validade errada', cc_rejected_bad_filled_card_number: 'número do cartão errado',
      cc_rejected_high_risk: 'recusado por segurança', cc_rejected_call_for_authorize: 'precisa autorizar com o banco',
      cc_rejected_card_disabled: 'cartão bloqueado', cc_rejected_max_attempts: 'muitas tentativas',
    };
    return `Recusado${why[detail] ? ` (${why[detail]})` : ' pelo banco'}`;
  }
  return detail;
}

function safeMask(enc: string | null) {
  if (!enc) return null;
  try { return maskCpf(decrypt(enc)); } catch { return '***'; }
}

const SOURCE_LABEL: Record<string, string> = { instagram: 'Instagram', ig: 'Instagram', facebook: 'Facebook / Meta', fb: 'Facebook / Meta', google: 'Google', tiktok: 'TikTok', whatsapp: 'WhatsApp' };

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireAdmin();
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const data = await getOrder(id);
  if (!data) notFound();
  const { order, items, events } = data;
  const [neighbors, journey, nOrders, views, together] = await Promise.all([
    orderNeighbors(order.id, order.createdAt), orderJourney(order.sessionId), customerOrderCount(order.email), getIntegrationViews(), sameBox(order),
  ]);
  const a = order.shippingAddress;
  const pd = order.paymentData ?? {};
  const pay = paymentOf(order.paymentStatus, order.status), ful = fulfillmentOf(order.status);
  const qty = items.reduce((s, i) => s + i.quantity, 0);
  const otherDiscount = order.discountCents - order.discounts.reduce((s, d) => s + d.cents, 0); // Pix discount and old orders
  const tagEvent = events.find(e => e.type === 'tags');
  const tags = ((tagEvent?.data as { tags?: string[] } | null)?.tags ?? []).filter(t => typeof t === 'string');
  const addressText = `${a.street}, ${a.number}${a.complement ? ` - ${a.complement}` : ''}, ${a.district}, ${a.city} - ${a.state}, ${a.cep}`;
  const utm = order.utm ?? {};
  const src = utm.source ? SOURCE_LABEL[utm.source.toLowerCase()] ?? utm.source : null;
  const phone = (a.phone || order.phone || '').replace(/\D/g, '');
  const wa = phone.length >= 10 ? `https://wa.me/${phone.length <= 11 ? '55' + phone : phone}` : null;
  const shipped = ['shipped', 'delivered'].includes(order.status);

  return (
    <Page>
      <PageHeader
        back={{ href: '/admin/pedidos/', label: 'Pedidos' }}
        title={`#${order.number}`}
        badges={<><Badge tone={pay.tone}>{pay.label}</Badge>{ful && <Badge tone={ful.tone}>{ful.label}</Badge>}</>}
        description={`${fmtDateTime(order.createdAt).replace(' ', ' às ')} · Loja online`}
        actions={<OrderHeaderActions neighbors={neighbors} order={{ id: order.id, number: order.number, name: order.name, status: order.status, paymentStatus: order.paymentStatus, trackingCode: order.trackingCode, trackingUrl: order.trackingUrl, shippingLabelId: order.shippingLabelId, publicToken: order.publicToken, stockReserved: order.stockReserved }} />}
      />

      <Layout
        main={<>
          {/* items + fulfillment */}
          <Card padded={false}>
            <div className="flex flex-wrap items-center gap-2 px-4 pt-4 sm:px-5">
              {ful && <Badge tone={ful.tone}>{ful.label}</Badge>}
              <p className="text-[13px] font-semibold text-gray-900">{qty} {qty === 1 ? 'item' : 'itens'}</p>
              {order.shipping && <p className="ml-auto flex items-center gap-1.5 text-xs text-gray-500"><Truck className="h-3.5 w-3.5" /> {order.shipping.carrier} {order.shipping.name}{order.shipping.days ? ` · até ${order.shipping.days} dias úteis` : ''}</p>}
            </div>
            {together.length > 0 && (
              <div className="mx-4 mt-3 flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2.5 text-[13px] text-amber-900 ring-1 ring-amber-200 sm:mx-5">
                <Package className="mt-0.5 h-4 w-4 shrink-0" />
                <p>{shipped ? 'Vai na mesma caixa que ' : <><b>Mande na mesma caixa.</b> Compra em 1 clique da mesma cliente: </>}{together.map((x, i) => <span key={x.id}>{i > 0 && ', '}<Link href={`/admin/pedidos/${x.id}/`} className="font-semibold underline">#{x.number}</Link>{x.paid ? '' : ' (ainda não pago)'}</span>)}.</p>
              </div>
            )}
            {shipped && order.trackingCode && (
              <div className="mx-4 mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-teal-50/60 px-3 py-2 text-[13px] ring-1 ring-teal-100 sm:mx-5">
                <Truck className="h-4 w-4 text-teal-700" />
                <span className="text-gray-600">Rastreio:</span>
                {order.trackingUrl ? <a href={order.trackingUrl} target="_blank" rel="noreferrer" className="font-mono font-semibold text-teal-800 hover:underline">{order.trackingCode}</a> : <span className="font-mono font-semibold">{order.trackingCode}</span>}
                <CopyButton value={order.trackingCode} label="Copiar rastreio" />
              </div>
            )}
            <ul className="mt-2 divide-y divide-gray-100">
              {items.map(it => (
                <li key={it.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                  <div className="relative h-14 w-11 shrink-0 overflow-hidden rounded-lg bg-gray-100 ring-1 ring-black/5">
                    {it.imageUrl && <Image src={it.imageUrl} alt="" fill sizes="44px" className="object-cover" />}
                    {it.quantity > 1 && <span className="absolute -right-0 -top-0 rounded-bl-md bg-gray-900 px-1 text-[10px] font-bold text-white">{it.quantity}</span>}
                  </div>
                  <div className="min-w-0 flex-1">
                    {it.productId ? <Link href={`/admin/produtos/${it.productId}/`} className="line-clamp-1 text-[13px] font-medium text-gray-900 hover:underline">{it.title}</Link>
                      : <p className="line-clamp-1 text-[13px] font-medium text-gray-900">{it.title}</p>}
                    {it.offer?.startsWith('bump:') && <span className="mt-0.5 mr-1 inline-block rounded-md bg-amber-100 px-1.5 py-px text-[11px] font-medium text-amber-900">Oferta da finalização</span>}
                    {it.offer?.startsWith('upsell:') && <span className="mt-0.5 mr-1 inline-block rounded-md bg-amber-100 px-1.5 py-px text-[11px] font-medium text-amber-900">Compra em 1 clique</span>}
                    {it.variantTitle && <span className="mt-0.5 inline-block rounded-md bg-gray-100 px-1.5 py-px text-[11px] text-gray-600">{it.variantTitle}</span>}
                    {it.sku && <p className="mt-0.5 text-[11px] text-gray-400">SKU {it.sku}</p>}
                  </div>
                  <div className="text-right text-[13px] tabular-nums">
                    <p className="text-gray-500">{brl(it.priceCents)} × {it.quantity}</p>
                    <p className="font-medium text-gray-900">{brl(it.quantity * it.priceCents)}</p>
                  </div>
                </li>
              ))}
            </ul>
            <FulfillmentActions isOwner={user.role === 'owner'} canBuyLabel={views.find(v => v.id === 'melhorenvio')?.status === 'connected'}
              order={{ id: order.id, number: order.number, name: order.name, status: order.status, paymentStatus: order.paymentStatus, trackingCode: order.trackingCode, trackingUrl: order.trackingUrl, shippingLabelId: order.shippingLabelId, publicToken: order.publicToken }} />
          </Card>

          {/* payment */}
          <Card padded={false}>
            <div className="flex items-center gap-2 px-4 pt-4 sm:px-5"><Badge tone={pay.tone}>{pay.label}</Badge><p className="text-[13px] font-semibold text-gray-900">Pagamento</p></div>
            <dl className="space-y-2 px-4 py-4 text-[13px] sm:px-5">
              <div className="flex justify-between gap-3"><dt className="text-gray-600">Subtotal <span className="text-gray-400">· {qty} {qty === 1 ? 'item' : 'itens'}</span></dt><dd className="tabular-nums">{brl(order.subtotalCents)}</dd></div>
              {order.discounts.filter(d => d.cents > 0).map((d, i) => <div key={i} className="flex justify-between gap-3"><dt className="min-w-0 text-gray-600">{d.kind === 'promo' ? 'Promoção' : d.kind === 'goal' ? 'Prêmio da barra' : 'Cupom'} <span className="text-gray-400">· {d.label}</span></dt><dd className="tabular-nums text-emerald-700">−{brl(d.cents)}</dd></div>)}
              {otherDiscount > 0 && <div className="flex justify-between gap-3"><dt className="text-gray-600">Desconto {order.couponCode && <span className="ml-1 rounded-md bg-gray-100 px-1.5 py-px font-mono text-[11px] text-gray-700">{order.couponCode}</span>}</dt><dd className="tabular-nums text-emerald-700">−{brl(otherDiscount)}</dd></div>}
              <div className="flex justify-between gap-3"><dt className="text-gray-600">Frete <span className="text-gray-400">· {order.shipping ? `${order.shipping.carrier} ${order.shipping.name}` : '—'}</span></dt><dd className="tabular-nums">{order.shippingCents ? brl(order.shippingCents) : 'Grátis'}</dd></div>
              <div className="flex justify-between gap-3 border-t border-gray-100 pt-2 text-sm font-semibold text-gray-900"><dt>Total</dt><dd className="tabular-nums">{brl(order.totalCents)}</dd></div>
            </dl>
            <div className="border-t border-gray-100 bg-gray-50/60 px-4 py-3.5 sm:px-5">
              <DL rows={[
                [order.paymentStatus === 'approved' ? 'Pago pela cliente' : 'Valor a pagar', <b key="v" className="font-semibold tabular-nums">{brl(order.totalCents)}</b>],
                ['Forma', `${PAYMENT_METHOD[order.paymentMethod]}${pd.installments && order.paymentMethod === 'credit_card' ? ` · ${pd.installments}x de ${brl(Math.round(order.totalCents / pd.installments))}` : ''}`],
                ...(pd.cardBrand ? [['Cartão', `${pd.cardBrand.toUpperCase()}${pd.cardLast4 ? ` •••• ${pd.cardLast4}` : ''}`] as [string, string]] : []),
                ...(order.paidAt ? [['Pago em', fmtDateTime(order.paidAt)] as [string, string]] : []),
                ['Processado por', PROVIDER_LABEL[order.paymentProvider] ?? order.paymentProvider],
                ...(order.paymentId ? [['Código da transação', <span key="p" className="font-mono text-xs">{order.paymentId}</span>] as [string, React.ReactNode]] : []),
                ...(paymentDetail(pd.statusDetail) ? [['Detalhe', paymentDetail(pd.statusDetail)!] as [string, string]] : []),
              ]} />
            </div>
          </Card>

          <Card>
            <CardTitle>Histórico do pedido</CardTitle>
            <Timeline orderId={order.id} me={user.name} events={events.filter(e => e.type !== 'tags').map(e => ({ id: e.id, type: e.type, message: e.message, actor: e.actor, createdAt: e.createdAt.toISOString() }))} />
          </Card>
        </>}
        aside={<>
          <AdminNoteCard orderId={order.id} initial={order.adminNote ?? ''} customerNote={order.customerNote} />

          <Card padded={false}>
            <div className="px-4 pt-4 sm:px-5"><CardTitle>Cliente</CardTitle></div>
            <div className="px-4 pb-4 sm:px-5">
              <Link href={`/admin/clientes/${encodeURIComponent(order.email.toLowerCase())}/`} className="group flex items-center gap-3">
                <Avatar name={order.name} size={36} />
                <span className="min-w-0">
                  <span className="block truncate text-[13px] font-semibold text-[#5a1f2d] group-hover:underline">{order.name}</span>
                  <span className="block text-xs text-gray-500">{nOrders} {nOrders === 1 ? 'pedido' : 'pedidos'}{nOrders === 1 ? ' · primeira compra' : ''}</span>
                </span>
              </Link>
            </div>
            <div className="border-t border-gray-100 px-4 py-3.5 sm:px-5">
              <p className="mb-2 text-xs font-semibold text-gray-500">Contato</p>
              <div className="space-y-1.5 text-[13px] text-gray-700">
                <div className="flex items-center gap-2"><Mail className="h-4 w-4 shrink-0 text-gray-400" /><a href={`mailto:${order.email}`} className="min-w-0 flex-1 truncate text-[#5a1f2d] hover:underline">{order.email}</a><CopyButton value={order.email} label="Copiar e-mail" /></div>
                {order.phone && <div className="flex items-center gap-2"><MessageCircle className="h-4 w-4 shrink-0 text-gray-400" />{wa ? <a href={wa} target="_blank" rel="noreferrer" className="flex-1 text-[#5a1f2d] hover:underline">{order.phone}</a> : <span className="flex-1">{order.phone}</span>}</div>}
                {order.cpfEncrypted && <CpfReveal orderId={order.id} masked={safeMask(order.cpfEncrypted) ?? ''} canReveal={user.role === 'owner'} />}
              </div>
            </div>
            <div className="border-t border-gray-100 px-4 py-3.5 sm:px-5">
              <div className="mb-2 flex items-center justify-between"><p className="text-xs font-semibold text-gray-500">Endereço de entrega</p><CopyButton value={`${a.name}\n${addressText}`} label="Copiar endereço" /></div>
              <address className="text-[13px] not-italic leading-relaxed text-gray-700">
                {a.name}<br />{a.street}, {a.number}{a.complement ? ` – ${a.complement}` : ''}<br />{a.district}<br />{a.city} – {a.state}<br />CEP {a.cep}
                {a.phone && <><br />Tel. {a.phone}</>}
              </address>
              <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addressText)}`} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-[#66253a] hover:underline"><MapPin className="h-3.5 w-3.5" /> Ver no mapa</a>
            </div>
          </Card>

          <Card>
            <CardTitle description="Como a cliente chegou até a compra.">De onde veio</CardTitle>
            <div className="space-y-2.5 text-[13px]">
              <div className="flex items-start gap-2.5"><Globe className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" /><div><p className="font-medium text-gray-900">{src ?? 'Acesso direto'}</p><p className="text-xs text-gray-500">{src ? [utm.medium && `tipo: ${utm.medium}`, utm.campaign && `campanha: ${utm.campaign}`].filter(Boolean).join(' · ') || 'Sem campanha' : 'Digitou o endereço, usou um link salvo ou sem rastreio.'}</p></div></div>
              {journey && <>
                <div className="flex items-start gap-2.5"><MousePointerClick className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" /><div><p className="text-gray-900">Entrou por <span className="font-medium">{journey.landing === '/' ? 'Página inicial' : journey.landing ?? '—'}</span></p><p className="text-xs text-gray-500">Viu {journey.pages} {journey.pages === 1 ? 'página' : 'páginas'} e {journey.products} {journey.products === 1 ? 'produto' : 'produtos'}</p></div></div>
                <div className="flex items-start gap-2.5"><Clock className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" /><div><p className="text-gray-900">Primeira visita {fmtRelative(journey.firstAt)}</p><p className="text-xs text-gray-500">{fmtDateTime(journey.firstAt)}</p></div></div>
                {journey.device && <div className="flex items-center gap-2.5"><Smartphone className="h-4 w-4 shrink-0 text-gray-400" /><p className="text-gray-900">{journey.device === 'mobile' ? 'Comprou pelo celular' : 'Comprou pelo computador'}</p></div>}
              </>}
            </div>
          </Card>

          <TagsCard orderId={order.id} initial={tags} />
        </>}
      />
    </Page>
  );
}
