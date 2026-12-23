import type { Metadata } from 'next';
import Link from 'next/link';
import { ChevronRight, Gift, Package, PartyPopper, Plus, Sparkles, Timer, Tag, Ticket, Zap, type LucideIcon } from 'lucide-react';
import { requireAdmin } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { brl } from '@/lib/money';
import { listPromotions, offerResults } from '@/lib/admin/queries/offers';
import { barSummary, promoRule, promoStatus } from '@/lib/admin/offer-utils';
import { fmtDay } from '@/lib/admin/coupon-utils';
import { Badge, Card, CardTitle, EmptyState, Page, PageHeader, Stat, btn } from '@/components/admin/ui/basic';
import { PromotionToggle } from '@/components/admin/offers/promotion-toggle';
import { RulesCard } from '@/components/admin/offers/forms';

export const metadata: Metadata = { title: 'Ofertas' };
const n = (x: number, one: string, many: string) => `${x} ${x === 1 ? one : many}`;

export default async function OffersPage() {
  await requireAdmin();
  const [{ offers: o }, promos, r] = await Promise.all([getSettings(), listPromotions(), offerResults(30)]);
  const now = Date.now();
  const bumpsOn = o.bumps.filter(b => b.enabled).length;
  const upsellOn = o.upsell.items.filter(i => i.enabled).length;
  const diff = r.prevTicket ? Math.round(((r.ticket - r.prevTicket) / r.prevTicket) * 100) : null;
  return (
    <Page>
      <PageHeader title="Ofertas" description="Tudo que faz a cliente levar mais peças na mesma compra e voltar depois."
        actions={<Link href="/admin/ofertas/promocao/nova/" className={btn('primary')}><Plus className="h-4 w-4" /> Criar promoção</Link>} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Valor médio por pedido" value={r.orders ? brl(r.ticket) : '—'} sub={diff == null ? 'Últimos 30 dias' : `${diff >= 0 ? '+' : ''}${diff}% que nos 30 dias antes`} />
        <Stat label="Peças por pedido" value={r.orders ? (r.pieces / r.orders).toFixed(1).replace('.', ',') : '—'} sub="Últimos 30 dias" />
        <Stat label="Vendido na hora de pagar" value={brl(r.bump.cents)} sub={n(r.bump.orders, 'pedido', 'pedidos')} />
        <Stat label="Vendido em 1 clique" value={brl(r.upsell.cents)} sub={r.upsell.seen ? `${r.upsell.orders} de ${n(r.upsell.seen, 'cliente que viu', 'clientes que viram')}` : 'Depois do pagamento'} />
        <Stat label="Vendido com cupom de volta" value={brl(r.thanks.cents)} sub={`${r.thanks.used} de ${n(r.thanks.made, 'cupom usado', 'cupons usados')}`} />
      </div>

      <Card padded={false} className="mt-4 lg:mt-5">
        <div className="px-4 pt-4 sm:px-5 sm:pt-5"><CardTitle description="Leve 3 por um preço, leve 3 e pague 2, desconto por quantidade. Aparecem na página do produto, e cada produto pode ter a sua.">Promoções por quantidade</CardTitle></div>
        {!promos.length ? (
          <EmptyState compact icon={Tag} title="Nenhuma promoção ainda" description="Escolha as coleções ou os produtos, quantas peças e o preço."
            action={<Link href="/admin/ofertas/promocao/nova/" className={btn('primary')}><Plus className="h-4 w-4" /> Criar promoção</Link>} />
        ) : (
          <ul className="divide-y divide-gray-100 border-t border-gray-100">
            {promos.map(p => {
              const st = promoStatus(p, now);
              return (
                <li key={p.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                  <PromotionToggle id={p.id} on={p.isActive} name={p.name} />
                  <Link href={`/admin/ofertas/promocao/${p.id}/`} className="group flex min-w-0 flex-1 items-center gap-3">
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1"><b className="truncate text-sm font-semibold text-gray-900 group-hover:underline">{p.name}</b><Badge tone={st.tone}>{st.label}</Badge></span>
                      <span className="mt-0.5 block text-[13px] text-gray-500">{promoRule(p, p.kit.sameProduct)} {p.scope === 'all' ? 'Loja toda.' : p.scope === 'products' ? `${n(p.productIds.length, 'produto', 'produtos')}.` : `${n(p.collectionIds.length, 'coleção', 'coleções')}.`}{p.endsAt ? ` Até ${fmtDay(p.endsAt)}.` : ''}</span>
                    </span>
                    {p.orders > 0 && <span className="hidden shrink-0 text-right text-[13px] sm:block"><b className="block tabular-nums text-gray-900">{brl(p.revenue)}</b><span className="text-xs text-gray-500">{n(p.orders, 'pedido', 'pedidos')}</span></span>}
                    <ChevronRight className="h-4 w-4 shrink-0 text-gray-400" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:mt-5 lg:gap-4">
        <OfferLink href="/admin/ofertas/barra/" icon={PartyPopper} title="Barra de prêmios" where="No carrinho" on={o.bar.enabled} text={barSummary(o.bar)} result={r.bar.orders ? `${n(r.bar.orders, 'pedido ganhou', 'pedidos ganharam')} prêmio em 30 dias` : null} />
        <OfferLink href="/admin/ofertas/sugestoes/" icon={Sparkles} title="Sugestões de peças" where="No carrinho" on={o.recs.enabled} text={o.recs.mode === 'auto' ? 'A loja escolhe o que combina.' : `Você escolheu ${n(o.recs.productIds.length, 'peça', 'peças')}.`} />
        <OfferLink href="/admin/ofertas/checkout/" icon={Zap} title="Oferta na hora de pagar" where="Na finalização da compra" on={bumpsOn > 0} text={bumpsOn ? `${n(bumpsOn, 'peça', 'peças')} com preço especial.` : 'Escolha uma peça para oferecer com desconto.'} result={r.bump.orders ? `${n(r.bump.orders, 'cliente aceitou', 'clientes aceitaram')} em 30 dias` : null} />
        <OfferLink href="/admin/ofertas/um-clique/" icon={Timer} title="Compra em 1 clique" where="Depois de pagar, antes do obrigado" on={o.upsell.enabled && upsellOn > 0} text={upsellOn ? `${n(upsellOn, 'peça', 'peças')} por ${o.upsell.minutes} minutos. Ela toca e o Pix já sai.` : 'Ela acabou de pagar, toca em “EU QUERO” e o Pix já sai na hora.'} result={r.upsell.seen ? `${r.upsell.orders} de ${n(r.upsell.seen, 'cliente comprou', 'clientes compraram')} em 30 dias` : null} />
        <OfferLink href="/admin/ofertas/obrigado/" icon={Gift} title="Cupom para voltar" where="Na página de obrigado" on={o.thanks.enabled} text={`${o.thanks.percent}% de desconto por ${o.thanks.hours} horas depois da compra.`} result={r.thanks.made ? `${r.thanks.used} de ${n(r.thanks.made, 'cupom usado', 'cupons usados')} em 30 dias` : null} />
      </div>

      <div className="mt-4 lg:mt-5"><RulesCard initial={{ stack: o.stack, couponInCart: o.couponInCart, confetti: o.confetti }} /></div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:mt-5 lg:gap-4">
        <Quick href="/admin/cupons/" icon={Ticket} title="Cupons" text="Códigos como BEMVINDA10" />
        <Quick href="/admin/editor/?abrir=cart" icon={Package} title="Aparência do carrinho" text="Textos, cores e banners no editor" />
      </div>
    </Page>
  );
}

function OfferLink({ href, icon: Icon, title, where, on, text, result }: { href: string; icon: LucideIcon; title: string; where: string; on: boolean; text: string; result?: string | null }) {
  return (
    <Link href={href} className="group flex items-start gap-3.5 rounded-xl border border-gray-200/80 bg-white p-4 shadow-[0_1px_3px_rgba(16,24,40,.05)] transition hover:border-gray-300 hover:shadow-md sm:p-5">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#dcaeb5]/30 text-[#5a1f2d]"><Icon className="h-5 w-5" /></span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center justify-between gap-2"><b className="text-sm font-semibold text-gray-900 group-hover:underline">{title}</b><Badge tone={on ? 'green' : 'gray'}>{on ? 'Ligada' : 'Desligada'}</Badge></span>
        <span className="block text-xs text-gray-500">{where}</span>
        <span className="mt-1.5 block text-[13px] text-gray-700">{text}</span>
        {result && <span className="mt-1 block text-[13px] font-medium text-emerald-700">{result}</span>}
      </span>
    </Link>
  );
}

function Quick({ href, icon: Icon, title, text }: { href: string; icon: LucideIcon; title: string; text: string }) {
  return (
    <Link href={href} className="flex items-center gap-3 rounded-xl border border-gray-200/80 bg-white px-4 py-3 transition hover:border-gray-300 hover:bg-gray-50">
      <Icon className="h-4 w-4 text-gray-500" /><span className="min-w-0 flex-1 text-[13px]"><b className="font-semibold text-gray-900">{title}</b> <span className="text-gray-500">· {text}</span></span><ChevronRight className="h-4 w-4 text-gray-400" />
    </Link>
  );
}
