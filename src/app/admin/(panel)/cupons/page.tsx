import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { BadgePercent, CircleDollarSign, Plus, Tag, Truck } from 'lucide-react';
import { requireAdmin } from '@/lib/auth';
import { listCoupons } from '@/lib/admin/queries/coupons';
import { couponHeadline, couponStatus, fmtDay } from '@/lib/admin/coupon-utils';
import { brl } from '@/lib/money';
import { Badge, Card, EmptyState, Page, PageHeader, btn } from '@/components/admin/ui/basic';
import { ViewTabs } from '@/components/admin/ui/controls';

export const metadata: Metadata = { title: 'Cupons' };

const TABS = { todos: 'Todos', ativo: 'Ativos', agendado: 'Agendados', expirado: 'Expirados ou esgotados', desligado: 'Desligados' } as const;
type TabKey = keyof typeof TABS;
const TYPE_ICON = { percent: BadgePercent, fixed: CircleDollarSign, free_shipping: Truck } as const;

export default async function CouponsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireAdmin();
  const sp = await searchParams;
  if (sp.novo) redirect('/admin/cupons/novo/');
  const now = Date.now();
  const all = (await listCoupons()).map(r => ({ ...r, st: couponStatus(r, now) }));
  const tab: TabKey = sp.status && sp.status in TABS ? (sp.status as TabKey) : 'todos';
  const match = (k: string, t: TabKey) => t === 'todos' || k === t || (t === 'expirado' && (k === 'esgotado'));
  const rows = all.filter(r => match(r.st.key, tab));
  const counts = Object.fromEntries((Object.keys(TABS) as TabKey[]).map(t => [t, all.filter(r => match(r.st.key, t)).length]));

  return (
    <Page width="wide">
      <PageHeader title="Cupons" back={{ href: '/admin/ofertas/', label: 'Ofertas' }} description="Cupons que a cliente digita no carrinho para ganhar desconto ou frete grátis."
        actions={<Link href="/admin/cupons/novo/" className={btn('primary')}><Plus className="h-4 w-4" /> Criar cupom</Link>} />
      {all.length === 0 ? (
        <Card><EmptyState icon={Tag} title="Crie seu primeiro cupom" description="Ex.: BEMVINDA10 dá 10% de desconto na primeira compra. Leva menos de um minuto."
          action={<Link href="/admin/cupons/novo/" className={btn('primary')}><Plus className="h-4 w-4" /> Criar cupom</Link>} /></Card>
      ) : (
        <Card padded={false}>
          <div className="border-b border-gray-100 px-2 pt-1">
            <ViewTabs current={tab} tabs={(Object.keys(TABS) as TabKey[]).map(t => ({ value: t, label: TABS[t], count: counts[t], href: t === 'todos' ? '/admin/cupons/' : `/admin/cupons/?status=${t}` }))} />
          </div>
          {rows.length === 0 ? (
            <EmptyState compact icon={Tag} title="Nenhum cupom aqui" description="Os cupons deste grupo vão aparecer aqui." />
          ) : (
            <>
              <ul className="divide-y divide-gray-100 md:hidden">
                {rows.map(r => {
                  const Icon = TYPE_ICON[r.type as keyof typeof TYPE_ICON] ?? Tag;
                  return (
                    <li key={r.id}>
                      <Link href={`/admin/cupons/${r.id}/`} className="flex items-center gap-3 px-3.5 py-3 active:bg-gray-50">
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-gray-100 text-gray-600"><Icon className="h-4 w-4" /></span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-mono text-[13px] font-semibold tracking-wide text-gray-900">{r.code}</p>
                          <p className="truncate text-xs text-gray-500">{couponHeadline(r)} · {r.usedCount}{r.maxUses ? `/${r.maxUses}` : ''} {r.usedCount === 1 && !r.maxUses ? 'uso' : 'usos'}</p>
                        </div>
                        <Badge tone={r.st.tone}>{r.st.label}</Badge>
                      </Link>
                    </li>
                  );
                })}
              </ul>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[820px] text-left text-[13px]">
                  <thead><tr className="border-b border-gray-200/80 bg-gray-50/80 text-xs text-gray-500">
                    <th className="px-4 py-2 font-medium">Código</th><th className="px-3 py-2 font-medium">O que dá</th><th className="px-3 py-2 font-medium">Situação</th>
                    <th className="px-3 py-2 font-medium">Usos</th><th className="px-3 py-2 text-right font-medium">Vendas com o cupom</th><th className="px-4 py-2 font-medium">Validade</th>
                  </tr></thead>
                  <tbody>
                    {rows.map(r => {
                      const Icon = TYPE_ICON[r.type as keyof typeof TYPE_ICON] ?? Tag;
                      const pct = r.maxUses ? Math.min(100, (r.usedCount / r.maxUses) * 100) : 0;
                      return (
                        <tr key={r.id} className="relative border-b border-gray-100 transition-colors last:border-0 hover:bg-gray-50">
                          <td className="px-4 py-2.5">
                            <Link href={`/admin/cupons/${r.id}/`} className="inline-flex items-center gap-2.5 after:absolute after:inset-0">
                              <span className="grid h-8 w-8 place-items-center rounded-lg bg-gray-100 text-gray-600"><Icon className="h-4 w-4" /></span>
                              <span className="font-mono text-[13px] font-semibold tracking-wide text-gray-900">{r.code}</span>
                            </Link>
                          </td>
                          <td className="px-3 py-2.5 text-gray-700">{couponHeadline(r)}{r.minSubtotalCents > 0 && <span className="block text-xs text-gray-500">acima de {brl(r.minSubtotalCents)}</span>}</td>
                          <td className="px-3 py-2.5"><Badge tone={r.st.tone}>{r.st.label}</Badge></td>
                          <td className="px-3 py-2.5">
                            <span className="tabular-nums text-gray-700">{r.usedCount}{r.maxUses ? <span className="text-gray-400"> de {r.maxUses}</span> : r.usedCount === 1 ? ' uso' : ' usos'}</span>
                            {r.maxUses ? <span className="mt-1 block h-1 w-24 overflow-hidden rounded-full bg-gray-100"><span className="block h-full rounded-full bg-[#7a2e3f]" style={{ width: `${pct}%` }} /></span> : null}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums"><span className="font-medium text-gray-900">{brl(r.revenue)}</span><span className="block text-xs text-gray-500">{r.paidOrders} {r.paidOrders === 1 ? 'pedido pago' : 'pedidos pagos'}</span></td>
                          <td className="px-4 py-2.5 text-gray-600">{r.endsAt ? `até ${fmtDay(r.endsAt)}` : r.startsAt ? `a partir de ${fmtDay(r.startsAt)}` : 'Sem data para acabar'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </Card>
      )}
    </Page>
  );
}
