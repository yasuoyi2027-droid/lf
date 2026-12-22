import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CircleCheck, CreditCard, Mail, MailCheck, MapPin, MessageCircle, MessageSquare, PackageCheck, ShoppingBag, Star, Truck, UserPlus, XCircle } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { requireAdmin } from '@/lib/auth';
import { customerTimeline, getCustomer, type CustomerEvent } from '@/lib/admin/queries/customers';
import { brl } from '@/lib/money';
import { fmtDate, fmtDateTime, fmtRelative } from '@/lib/admin/format';
import { fulfillmentOf, paymentOf } from '@/lib/admin/order-status';
import { Avatar, Badge, Card, CardTitle, EmptyState, Layout, Page, PageHeader, btn, cx } from '@/components/admin/ui/basic';
import { CopyButton, InfoTip } from '@/components/admin/ui/controls';
import { CustomerPrivacyActions } from '@/components/admin/customers/privacy-actions';

export const metadata: Metadata = { title: 'Cliente' };

const EV: Record<CustomerEvent['kind'], { icon: LucideIcon; cls: string }> = {
  signup: { icon: UserPlus, cls: 'bg-sky-50 text-sky-700' },
  order: { icon: ShoppingBag, cls: 'bg-gray-100 text-gray-600' },
  paid: { icon: CreditCard, cls: 'bg-emerald-50 text-emerald-700' },
  shipped: { icon: Truck, cls: 'bg-teal-50 text-teal-700' },
  delivered: { icon: PackageCheck, cls: 'bg-violet-50 text-violet-700' },
  cancelled: { icon: XCircle, cls: 'bg-gray-100 text-gray-500' },
  review: { icon: Star, cls: 'bg-amber-50 text-amber-700' },
  newsletter: { icon: MailCheck, cls: 'bg-teal-50 text-teal-700' },
  message: { icon: MessageSquare, cls: 'bg-sky-50 text-sky-700' },
};

export default async function CustomerPage({ params }: { params: Promise<{ email: string }> }) {
  const me = await requireAdmin();
  const email = decodeURIComponent((await params).email).toLowerCase();
  const [c, timeline] = await Promise.all([getCustomer(email), customerTimeline(email)]);
  if (!c) notFound();
  const a = c.address;
  const phone = (c.phone ?? '').replace(/\D/g, '');
  const wa = phone.length >= 10 ? `https://wa.me/${phone.length <= 11 ? '55' + phone : phone}` : null;
  const days = c.lastOrderAt ? Math.floor((Date.now() - new Date(c.lastOrderAt).getTime()) / 864e5) : null;

  return (
    <Page>
      <PageHeader back={{ href: '/admin/clientes/', label: 'Clientes' }} title={c.name || c.email}
        badges={<>{c.stats.orders >= 2 && <Badge tone="purple">Cliente fiel</Badge>}{c.acceptsMarketing && <Badge tone="teal">Newsletter</Badge>}</>}
        description={`${a ? `${a.city}/${a.state} · ` : ''}Cliente desde ${fmtDate(c.since)}`}
        actions={<>
          {wa && <a href={wa} target="_blank" rel="noreferrer" className={btn('secondary')}><MessageCircle className="h-4 w-4" /> WhatsApp</a>}
          <a href={`mailto:${c.email}`} className={btn('primary')}><Mail className="h-4 w-4" /> Mandar e-mail</a>
          {me.role === 'owner' && <CustomerPrivacyActions email={c.email} />}
        </>} />

      <Card padded={false} className="mb-4 grid grid-cols-2 divide-gray-100 sm:grid-cols-4 sm:divide-x">
        {[
          { l: 'Total gasto', v: brl(c.stats.spent), h: 'Soma de todos os pedidos pagos desta cliente.' },
          { l: 'Pedidos pagos', v: String(c.stats.orders), h: 'Quantas compras ela já pagou.' },
          { l: 'Valor médio', v: brl(c.stats.avg), h: 'Em média, quanto ela gasta por pedido.' },
          { l: 'Última compra', v: days == null ? '—' : days === 0 ? 'Hoje' : `há ${days} ${days === 1 ? 'dia' : 'dias'}`, h: 'Quanto tempo faz desde o último pedido.' },
        ].map((k, i) => (
          <div key={k.l} className={cx('px-4 py-3.5 sm:px-5', i < 2 && 'border-b border-gray-100 sm:border-b-0', i % 2 === 0 && 'border-r border-gray-100 sm:border-r-0')}>
            <p className="flex items-center gap-1.5 text-xs font-medium text-gray-500">{k.l} <InfoTip text={k.h} /></p>
            <p className="mt-1 text-lg font-semibold tabular-nums text-gray-900">{k.v}</p>
          </div>
        ))}
      </Card>

      <Layout
        main={<>
          <Card padded={false}>
            <div className="px-4 pt-4 sm:px-5"><CardTitle>Pedidos</CardTitle></div>
            {c.orders.length === 0 ? <EmptyState compact icon={ShoppingBag} title="Nenhum pedido ainda" description="Esta cliente se cadastrou mas ainda não comprou." /> : (
              <ul className="divide-y divide-gray-100 border-t border-gray-100">
                {c.orders.slice(0, 10).map(o => {
                  const pay = paymentOf(o.paymentStatus, o.status), ful = fulfillmentOf(o.status);
                  return (
                    <li key={o.id}>
                      <Link href={`/admin/pedidos/${o.id}/`} className="flex items-center gap-3 px-4 py-3 transition hover:bg-gray-50 sm:px-5">
                        <div className="min-w-0 flex-1"><p className="text-[13px] font-semibold text-gray-900">#{o.number}</p><p className="text-xs text-gray-500">{fmtDateTime(o.createdAt)}</p></div>
                        <div className="hidden gap-1.5 sm:flex"><Badge tone={pay.tone}>{pay.label}</Badge>{ful && <Badge tone={ful.tone}>{ful.label}</Badge>}</div>
                        <span className="w-24 text-right text-[13px] font-semibold tabular-nums">{brl(o.totalCents)}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
            {c.orders.length > 10 && <Link href={`/admin/pedidos/?q=${encodeURIComponent(c.email)}`} className="block border-t border-gray-100 px-5 py-3 text-center text-xs font-medium text-[#66253a] hover:bg-gray-50">Ver todos os {c.orders.length} pedidos</Link>}
          </Card>

          <Card>
            <CardTitle description="Tudo o que ela fez na loja, do mais novo para o mais antigo.">Histórico</CardTitle>
            {timeline.length === 0 ? <p className="text-[13px] text-gray-500">Nada registrado ainda.</p> : (
              <ol className="relative ml-4 border-l-2 border-gray-100 pl-6">
                {timeline.slice(0, 15).map((e, i) => {
                  const I = EV[e.kind];
                  const inner = (
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-[13px] text-gray-800">{e.text}</p>
                      <span className="shrink-0 text-[11px] text-gray-400" title={fmtDateTime(e.at)}>{fmtRelative(e.at)}</span>
                    </div>
                  );
                  return (
                    <li key={i} className="relative pb-4 last:pb-0">
                      <span className={cx('absolute -left-[37px] top-0 grid h-6 w-6 place-items-center rounded-full ring-4 ring-white', I.cls)}><I.icon className="h-3.5 w-3.5" /></span>
                      {e.href ? <Link href={e.href} className="block rounded-md hover:underline">{inner}</Link> : inner}
                    </li>
                  );
                })}
              </ol>
            )}
            {timeline.length > 15 && <p className="mt-3 text-xs text-gray-400">Mostrando os 15 acontecimentos mais recentes de {timeline.length}.</p>}
          </Card>
        </>}
        aside={<>
          <Card>
            <div className="mb-3 flex items-center gap-3"><Avatar name={c.name || c.email} size={44} /><div className="min-w-0"><p className="truncate text-sm font-semibold text-gray-900">{c.name || '—'}</p><p className="text-xs text-gray-500">{c.stats.orders} {c.stats.orders === 1 ? 'compra' : 'compras'}</p></div></div>
            <p className="mb-2 text-xs font-semibold text-gray-500">Contato</p>
            <div className="space-y-1.5 text-[13px] text-gray-700">
              <div className="flex items-center gap-2"><Mail className="h-4 w-4 shrink-0 text-gray-400" /><a href={`mailto:${c.email}`} className="min-w-0 flex-1 truncate text-[#5a1f2d] hover:underline">{c.email}</a><CopyButton value={c.email} label="Copiar e-mail" /></div>
              {c.phone && <div className="flex items-center gap-2"><MessageCircle className="h-4 w-4 shrink-0 text-gray-400" />{wa ? <a href={wa} target="_blank" rel="noreferrer" className="flex-1 text-[#5a1f2d] hover:underline">{c.phone}</a> : <span>{c.phone}</span>}</div>}
              {c.cpfMasked && <p className="flex items-center gap-2"><span className="w-4 text-[10px] font-bold text-gray-400">CPF</span><span className="font-mono text-[13px]">{c.cpfMasked}</span></p>}
            </div>
            <p className={cx('mt-3 flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs', c.acceptsMarketing ? 'bg-teal-50 text-teal-800' : 'bg-gray-50 text-gray-500')}>
              <CircleCheck className="h-3.5 w-3.5" /> {c.acceptsMarketing ? 'Aceita receber novidades por e-mail' : 'Não assinou as novidades'}
            </p>
          </Card>
          {a && (
            <Card>
              <CardTitle>Endereço mais recente</CardTitle>
              <address className="text-[13px] not-italic leading-relaxed text-gray-700">{a.street}, {a.number}{a.complement ? ` – ${a.complement}` : ''}<br />{a.district}<br />{a.city} – {a.state}<br />CEP {a.cep}</address>
              <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${a.street}, ${a.number}, ${a.city} - ${a.state}, ${a.cep}`)}`} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-[#66253a] hover:underline"><MapPin className="h-3.5 w-3.5" /> Ver no mapa</a>
            </Card>
          )}
          <Card>
            <CardTitle>Como conheceu a loja</CardTitle>
            <p className="text-[13px] text-gray-700">{c.firstUtm?.source ? <>Veio de <b className="font-medium">{sourceLabel(c.firstUtm.source)}</b>{c.firstUtm.campaign && <> · campanha {c.firstUtm.campaign}</>}</> : 'Acesso direto (sem link rastreado).'}</p>
            {c.reviews > 0 && <p className="mt-2 text-xs text-gray-500">Já enviou {c.reviews} {c.reviews === 1 ? 'avaliação' : 'avaliações'}.</p>}
          </Card>
        </>}
      />
    </Page>
  );
}

const SOURCE_LABEL: Record<string, string> = { instagram: 'Instagram', ig: 'Instagram', facebook: 'Facebook / Meta', fb: 'Facebook / Meta', google: 'Google', tiktok: 'TikTok', whatsapp: 'WhatsApp' };
function sourceLabel(s: string) {
  return SOURCE_LABEL[s.toLowerCase()] ?? s.charAt(0).toUpperCase() + s.slice(1);
}
