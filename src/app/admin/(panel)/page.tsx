import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, CircleAlert, ExternalLink, PackageCheck, ShoppingBag, Trophy } from 'lucide-react';
import { requireAdmin } from '@/lib/auth';
import { onlineNow } from '@/lib/presence';
import { getDashboard, resolvePeriod, type Bucket } from '@/lib/admin/queries/dashboard';
import { brl } from '@/lib/money';
import { fmtInt, fmtPct, fmtRelative } from '@/lib/admin/format';
import { fulfillmentOf, paymentOf } from '@/lib/admin/order-status';
import { Avatar, Badge, Card, CardTitle, EmptyState, Page, btn, cx } from '@/components/admin/ui/basic';
import { InfoTip } from '@/components/admin/ui/controls';
import { Sparkline } from '@/components/admin/ui/sparkline';
import { DashboardRange, DeltaPill, Funnel, LiveVisitors, SalesChart, SourcesTable } from '@/components/admin/dashboard/charts';
import { LaunchChecklist } from '@/components/admin/dashboard/launch-checklist';
import { getLaunchSteps } from '@/lib/admin/queries/launch';
import { EmailWarning } from '@/components/admin/email-warning';

export const metadata: Metadata = { title: 'Início' };

function greeting() {
  const h = Number(new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: 'numeric', hourCycle: 'h23' }).format(new Date()));
  return h < 5 ? 'Boa noite' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
}

type Kpi = { key: string; label: string; help: string; value: string; cur: number; prev: number | null; spark: number[]; sparkPrev: number[] | null; invert?: boolean };

export default async function DashboardPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireAdmin();
  const sp = await searchParams;
  const per = resolvePeriod(sp.p, sp.de, sp.ate, sp.cmp);
  const [{ cur, before, series, cmpSeries, utm, top, recent, low }, live, launch] = await Promise.all([
    getDashboard(per), onlineNow(), user.role === 'owner' ? getLaunchSteps(user.id) : null,
  ]);
  const showLaunch = !!launch && !launch.hidden;
  const first = user.name.split(' ')[0];

  const col = (s: Bucket[] | null, f: (b: Bucket) => number) => (s ? s.map(f) : null);
  const ratio = (a: number, b: number) => (b ? a / b : 0);
  const kpis: Kpi[] = [
    { key: 'rev', label: 'Vendas', help: 'Quanto entrou de dinheiro com pedidos pagos no período (já com frete e descontos).', value: brl(cur.revenue), cur: cur.revenue, prev: before?.revenue ?? null, spark: series.map(b => b.revenue), sparkPrev: col(cmpSeries, b => b.revenue) },
    { key: 'ord', label: 'Pedidos pagos', help: 'Quantos pedidos foram pagos no período. Pedidos esperando pagamento não entram aqui. A compra em 1 clique soma no valor do pedido de origem.', value: fmtInt(cur.orders), cur: cur.orders, prev: before?.orders ?? null, spark: series.map(b => b.orders), sparkPrev: col(cmpSeries, b => b.orders) },
    { key: 'avg', label: 'Valor médio por pedido', help: 'Em média, quanto cada cliente gastou por pedido (vendas ÷ pedidos). Também chamado de "ticket médio".', value: brl(cur.avgTicket), cur: cur.avgTicket, prev: before?.avgTicket ?? null, spark: series.map(b => ratio(b.revenue, b.orders)), sparkPrev: col(cmpSeries, b => ratio(b.revenue, b.orders)) },
    { key: 'ses', label: 'Visitas', help: 'Quantas vezes alguém entrou na loja. A mesma pessoa voltando outro dia conta de novo.', value: fmtInt(cur.sessions), cur: cur.sessions, prev: before?.sessions ?? null, spark: series.map(b => b.sessions), sparkPrev: col(cmpSeries, b => b.sessions) },
    { key: 'cv', label: 'Visitas que compraram', help: `De cada 100 visitas, quantas terminaram em compra (taxa de conversão). Ex.: ${fmtInt(cur.funnel.purchase)} compras em ${fmtInt(cur.sessions)} visitas.`, value: fmtPct(cur.conversion, cur.conversion > 0 && cur.conversion < 10 ? 2 : 1), cur: cur.conversion, prev: before?.conversion ?? null, spark: series.map(b => ratio(b.purchase, b.sessions)), sparkPrev: col(cmpSeries, b => ratio(b.purchase, b.sessions)) },
    { key: 'atc', label: 'Colocaram no carrinho', help: 'De cada 100 visitas, quantas colocaram pelo menos um produto no carrinho.', value: fmtPct(cur.addToCartRate, 1), cur: cur.addToCartRate, prev: before?.addToCartRate ?? null, spark: series.map(b => ratio(b.atc, b.sessions)), sparkPrev: col(cmpSeries, b => ratio(b.atc, b.sessions)) },
    { key: 'chk', label: 'Foram para o pagamento', help: 'De cada 100 visitas, quantas chegaram na tela de pagamento (checkout). Se for bem maior que as compras, muita gente está desistindo no pagamento.', value: fmtPct(cur.checkoutRate, 1), cur: cur.checkoutRate, prev: before?.checkoutRate ?? null, spark: series.map(b => ratio(b.checkout, b.sessions)), sparkPrev: col(cmpSeries, b => ratio(b.checkout, b.sessions)) },
  ];
  const toShip = recent.filter(o => o.status === 'paid' || o.status === 'processing').length;

  return (
    <Page width="wide">
      {sp['sem-permissao'] && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] text-amber-900">
          <CircleAlert className="h-4 w-4" /> Essa área é só para a dona da loja.
        </div>
      )}
      {/* the checklist already asks for the e-mail */}
      {!showLaunch && <EmailWarning isOwner={user.role === 'owner'} />}
      <div className="mb-5 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-gray-900 sm:text-2xl">{greeting()}, {first}!</h1>
          <p className="mt-1 text-[13px] text-gray-500">Aqui está o resumo da sua loja · <span className="font-medium text-gray-700">{per.label}</span>{per.cmp !== 'none' && <> comparado com {per.cmpLabel}</>}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <DashboardRange value={{ key: per.key, from: per.from, to: per.to }} compare={per.cmp} />
          <a href="/" target="_blank" rel="noreferrer" className={btn('secondary') + ' !h-9 text-[13px]'}>Ver loja <ExternalLink className="h-3.5 w-3.5" /></a>
        </div>
      </div>

      {showLaunch && <LaunchChecklist steps={launch.steps} />}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpis.map(k => (
          <Card key={k.key} padded={false} className="flex flex-col p-3.5 sm:p-4">
            <div className="flex items-start gap-1.5">
              <p className="min-w-0 text-[13px] font-medium leading-tight text-gray-600">{k.label}</p>
              <InfoTip text={k.help} />
            </div>
            <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <p className="text-xl font-semibold tabular-nums tracking-tight text-gray-900 sm:text-[22px]">{k.value}</p>
              {k.prev != null && <DeltaPill cur={k.cur} prev={k.prev} invert={k.invert} />}
            </div>
            <div className="mt-auto pt-2.5"><Sparkline data={k.spark} compare={k.sparkPrev} height={34} /></div>
          </Card>
        ))}
        <Card padded={false} className="p-3.5 sm:p-4"><LiveVisitors initial={live} /></Card>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2"><SalesChart data={series} compare={cmpSeries} gran={per.gran} cmpLabel={per.cmpLabel} /></Card>
        <Card>
          <CardTitle description="O caminho das visitas até a compra. Veja onde as pessoas desistem.">Do clique à compra</CardTitle>
          <Funnel steps={[
            { label: 'Entraram na loja', value: cur.funnel.sessions, help: 'Visitas na loja no período.' },
            { label: 'Viram um produto', value: cur.funnel.productView, help: 'Visitas que abriram a página de pelo menos um produto.' },
            { label: 'Colocaram no carrinho', value: cur.funnel.addToCart, help: 'Visitas que adicionaram algo ao carrinho.' },
            { label: 'Foram para o pagamento', value: cur.funnel.beginCheckout, help: 'Visitas que chegaram na tela de pagamento (checkout).' },
            { label: 'Compraram', value: cur.funnel.purchase, help: 'Visitas que terminaram com um pedido pago.' },
          ]} />
        </Card>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardTitle description="Instagram, anúncios, Google… Mostra de onde a cliente veio na primeira vez que entrou (pelo link rastreado).">De onde vêm as vendas</CardTitle>
          <SourcesTable rows={utm} />
        </Card>
        <Card padded={false}>
          <div className="px-4 pt-4 sm:px-5"><CardTitle action={<Link href="/admin/produtos/" className="text-xs font-medium text-[#66253a] hover:underline">Ver produtos</Link>}>Mais vendidos</CardTitle></div>
          {top.length === 0 ? <EmptyState compact icon={Trophy} title="Nenhuma venda no período" description="Quando vender, os campeões aparecem aqui." /> : (
            <ul className="pb-2">
              {top.map((p, i) => (
                <li key={(p.productId ?? p.title) + String(i)}>
                  <Link href={p.productId ? `/admin/produtos/${p.productId}/` : '/admin/produtos/'} className="flex items-center gap-3 px-4 py-2 transition hover:bg-gray-50 sm:px-5">
                    <span className={cx('grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] font-bold', i === 0 ? 'bg-amber-100 text-amber-700' : 'bg-gray-100 text-gray-500')}>{i + 1}</span>
                    <div className="relative h-11 w-9 shrink-0 overflow-hidden rounded-md bg-gray-100 ring-1 ring-black/5">{p.image && <Image src={p.image} alt="" fill sizes="36px" className="object-cover" />}</div>
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-[13px] font-medium text-gray-900">{p.title}</p>
                      <p className="text-xs text-gray-500">{p.qty} {p.qty === 1 ? 'vendido' : 'vendidos'}</p>
                    </div>
                    <span className="text-[13px] font-semibold tabular-nums text-gray-900">{brl(p.revenue)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card padded={false} className="lg:col-span-2">
          <div className="px-4 pt-4 sm:px-5">
            <CardTitle description={toShip ? `${toShip} dos últimos pedidos ainda precisam ser enviados.` : undefined}
              action={<Link href="/admin/pedidos/" className="inline-flex items-center gap-1 text-xs font-medium text-[#66253a] hover:underline">Ver todos <ArrowRight className="h-3 w-3" /></Link>}>Últimos pedidos</CardTitle>
          </div>
          {recent.length === 0 ? <EmptyState compact icon={ShoppingBag} title="Nenhum pedido ainda" description="Quando alguém comprar, o pedido aparece aqui." /> : (
            <ul className="divide-y divide-gray-100 border-t border-gray-100">
              {recent.map(o => {
                const pay = paymentOf(o.payment_status, o.status), ful = fulfillmentOf(o.status);
                return (
                  <li key={o.id}>
                    <Link href={`/admin/pedidos/${o.id}/`} className="flex items-center gap-3 px-4 py-2.5 transition hover:bg-gray-50 sm:px-5">
                      <Avatar name={o.name} size={32} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] text-gray-900"><b className="font-semibold">#{o.number}</b> · {o.name}</p>
                        <p className="text-xs text-gray-500">{fmtRelative(o.created_at)} · {o.items} {o.items === 1 ? 'item' : 'itens'}</p>
                      </div>
                      <div className="hidden gap-1.5 sm:flex"><Badge tone={pay.tone}>{pay.label}</Badge>{ful && <Badge tone={ful.tone}>{ful.label}</Badge>}</div>
                      <span className="w-24 text-right text-[13px] font-semibold tabular-nums text-gray-900">{brl(o.total_cents)}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card padded={false} id="estoque-baixo">
          <div className="px-4 pt-4 sm:px-5">
            <CardTitle description="Produtos com 2 unidades ou menos." action={low.total > 0 ? <Link href="/admin/produtos/?estoque=baixo" className="text-xs font-medium text-[#66253a] hover:underline">Ver {low.total}</Link> : undefined}>Estoque acabando</CardTitle>
          </div>
          {low.rows.length === 0 ? <EmptyState compact icon={PackageCheck} title="Estoque em dia" description="Nenhum produto acabando." /> : (
            <ul className="pb-2">
              {low.rows.map((v, i) => (
                <li key={i}>
                  <Link href={`/admin/produtos/${v.product_id}/`} className="flex items-center gap-3 px-4 py-2 transition hover:bg-gray-50 sm:px-5">
                    <div className="relative h-11 w-9 shrink-0 overflow-hidden rounded-md bg-gray-100 ring-1 ring-black/5">{v.image && <Image src={v.image} alt="" fill sizes="36px" className="object-cover" />}</div>
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-[13px] font-medium text-gray-900">{v.title}</p>
                      <p className="text-xs text-gray-500">{v.variant || 'Tamanho único'}</p>
                    </div>
                    <Badge tone={v.stock <= 0 ? 'red' : 'orange'}>{v.stock <= 0 ? 'Esgotado' : `${v.stock} ${v.stock === 1 ? 'unid.' : 'unids.'}`}</Badge>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </Page>
  );
}
