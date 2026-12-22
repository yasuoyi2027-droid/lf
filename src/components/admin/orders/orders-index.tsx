'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Printer, ShoppingBag, Truck } from 'lucide-react';
import { brl } from '@/lib/money';
import { fmtDateTime, fmtRelative, PAYMENT_METHOD, PAYMENT_STATUS } from '@/lib/admin/format';
import { fulfillmentOf, paymentOf } from '@/lib/admin/order-status';
import { Badge, EmptyState, btn, cx } from '../ui/basic';
import { BulkBar, Checkbox, DateFilter, FilterOptions, FilterPill, Pagination, SearchInput, bulkBtn, useQueryParams } from '../ui/controls';
import { ShipModal, type ShipTarget } from './ship-modal';

export type OrderRow = {
  id: number; number: number; name: string; email: string; createdAt: string; status: string; paymentStatus: string; paymentMethod: string;
  totalCents: number; items: number; source: string | null; medium: string | null; trackingCode: string | null;
};

const SOURCES = [
  { value: 'instagram', label: 'Instagram' }, { value: 'facebook', label: 'Facebook / Meta' }, { value: 'google', label: 'Google' },
  { value: 'tiktok', label: 'TikTok' }, { value: 'whatsapp', label: 'WhatsApp' }, { value: 'direto', label: 'Direto (sem rastreio)' },
];
const srcLabel = (s: string | null) => {
  if (!s) return 'Direto';
  const v = s.toLowerCase();
  const known = SOURCES.find(x => v.startsWith(x.value))?.label;
  return known ?? s.charAt(0).toUpperCase() + s.slice(1);
};

export function OrdersToolbar() {
  const { sp, set } = useQueryParams();
  const pay = sp.get('pay') ?? '', method = sp.get('method') ?? '', origem = sp.get('origem') ?? '';
  const any = pay || method || origem || sp.get('de') || sp.get('ate') || sp.get('q');
  return (
    <div className="flex flex-col gap-2 border-b border-gray-100 px-3 py-2.5 lg:flex-row lg:items-center">
      <SearchInput placeholder="Buscar pedido, cliente ou rastreio" className="lg:max-w-sm" />
      <div className="flex flex-wrap items-center gap-1.5">
        <FilterPill label="Pagamento" value={pay ? PAYMENT_STATUS[pay]?.label : null} onClear={() => set({ pay: null })}>
          {close => <FilterOptions value={pay} options={Object.entries(PAYMENT_STATUS).map(([value, v]) => ({ value, label: v.label }))} onPick={v => { set({ pay: v }); close(); }} />}
        </FilterPill>
        <FilterPill label="Forma de pagamento" value={method ? PAYMENT_METHOD[method] : null} onClear={() => set({ method: null })}>
          {close => <FilterOptions value={method} options={Object.entries(PAYMENT_METHOD).map(([value, label]) => ({ value, label }))} onPick={v => { set({ method: v }); close(); }} />}
        </FilterPill>
        <FilterPill label="De onde veio" value={origem ? SOURCES.find(s => s.value === origem)?.label ?? origem : null} onClear={() => set({ origem: null })}>
          {close => <FilterOptions value={origem} options={SOURCES} onPick={v => { set({ origem: v }); close(); }} />}
        </FilterPill>
        <DateFilter />
        {any && <Link href={`/admin/pedidos/${sp.get('view') ? `?view=${sp.get('view')}` : ''}`} className="px-2 text-xs font-medium text-gray-500 hover:text-gray-900">Limpar tudo</Link>}
      </div>
    </div>
  );
}

export function OrdersTable({ rows, page, pageSize, total, filtered }: { rows: OrderRow[]; page: number; pageSize: number; total: number; filtered: boolean }) {
  const router = useRouter();
  const [sel, setSel] = useState<Set<number>>(new Set());
  const [active, setActive] = useState(-1);
  const [ship, setShip] = useState<ShipTarget[] | null>(null);
  useEffect(() => { setSel(new Set()); setActive(-1); }, [rows]);

  const toggle = (id: number) => setSel(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const all = rows.length > 0 && rows.every(r => sel.has(r.id));
  const some = !all && rows.some(r => sel.has(r.id));
  const selected = useMemo(() => rows.filter(r => sel.has(r.id)), [rows, sel]);
  const shippable = selected.filter(r => ['paid', 'processing', 'shipped'].includes(r.status));

  // j/k to move, Enter to open, x to select
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (document.querySelector('[role=dialog]')) return;
      if (e.key === 'j') { e.preventDefault(); setActive(a => Math.min(rows.length - 1, a + 1)); }
      else if (e.key === 'k') { e.preventDefault(); setActive(a => Math.max(0, a - 1)); }
      else if (e.key === 'Enter' && active >= 0 && rows[active]) { e.preventDefault(); router.push(`/admin/pedidos/${rows[active].id}/`); }
      else if (e.key === 'x' && active >= 0 && rows[active]) { e.preventDefault(); toggle(rows[active].id); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [rows, active, router]);
  useEffect(() => { if (active >= 0) document.querySelector(`[data-row="${active}"]`)?.scrollIntoView({ block: 'nearest' }); }, [active]);

  if (rows.length === 0) {
    return (
      <EmptyState icon={ShoppingBag} title={filtered ? 'Nenhum pedido encontrado' : 'Nenhum pedido aqui'}
        description={filtered ? 'Tente mudar os filtros ou a busca.' : 'Quando alguém comprar na loja, o pedido aparece aqui.'}
        action={filtered ? <Link href="/admin/pedidos/" className={btn('secondary')}>Limpar filtros</Link> : <a href="/" target="_blank" rel="noreferrer" className={btn('secondary')}>Ver a loja</a>} />
    );
  }

  return (
    <>
      {/* phones: cards */}
      <ul className="divide-y divide-gray-100 md:hidden">
        {rows.map(r => {
          const pay = paymentOf(r.paymentStatus, r.status), ful = fulfillmentOf(r.status);
          return (
            <li key={r.id} className={cx('flex gap-3 px-3.5 py-3', sel.has(r.id) && 'bg-[#dcaeb5]/10')}>
              <Checkbox checked={sel.has(r.id)} onChange={() => toggle(r.id)} label={`Selecionar pedido ${r.number}`} className="mt-0.5" />
              <Link href={`/admin/pedidos/${r.id}/`} className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold text-gray-900">#{r.number} <span className="font-normal text-gray-500">· {fmtRelative(r.createdAt)}</span></span>
                  <span className="text-[13px] font-semibold tabular-nums text-gray-900">{brl(r.totalCents)}</span>
                </div>
                <p className="mt-0.5 truncate text-[13px] text-gray-600">{r.name}</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5"><Badge tone={pay.tone}>{pay.label}</Badge>{ful && <Badge tone={ful.tone}>{ful.label}</Badge>}</div>
              </Link>
            </li>
          );
        })}
      </ul>

      {/* desktop: table */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[860px] text-left text-[13px]">
          <thead>
            <tr className="border-b border-gray-200/80 bg-gray-50/80 text-xs text-gray-500">
              <th className="w-10 py-2 pl-4"><Checkbox checked={all} indeterminate={some} onChange={v => setSel(v ? new Set(rows.map(r => r.id)) : new Set())} label="Selecionar todos" /></th>
              <th className="px-3 py-2 font-medium">Pedido</th>
              <th className="px-3 py-2 font-medium">Data</th>
              <th className="px-3 py-2 font-medium">Cliente</th>
              <th className="px-3 py-2 font-medium">De onde veio</th>
              <th className="px-3 py-2 text-right font-medium">Total</th>
              <th className="px-3 py-2 font-medium">Pagamento</th>
              <th className="px-3 py-2 font-medium">Entrega</th>
              <th className="py-2 pl-3 pr-4 text-right font-medium">Itens</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => {
              const pay = paymentOf(r.paymentStatus, r.status), ful = fulfillmentOf(r.status);
              const on = sel.has(r.id);
              return (
                <tr key={r.id} data-row={i} onClick={() => router.push(`/admin/pedidos/${r.id}/`)} onMouseEnter={() => setActive(i)}
                  className={cx('cursor-pointer border-b border-gray-100 transition-colors last:border-0', on ? 'bg-[#dcaeb5]/[.12]' : i === active ? 'bg-gray-50' : 'hover:bg-gray-50')}>
                  <td className="py-2.5 pl-4" onClick={e => e.stopPropagation()}><Checkbox checked={on} onChange={() => toggle(r.id)} label={`Selecionar pedido ${r.number}`} /></td>
                  <td className="px-3 py-2.5"><Link href={`/admin/pedidos/${r.id}/`} onClick={e => e.stopPropagation()} className="font-semibold text-gray-900 hover:underline">#{r.number}</Link></td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-gray-600" title={fmtDateTime(r.createdAt)}>{fmtRelative(r.createdAt)}</td>
                  <td className="max-w-[220px] px-3 py-2.5"><p className="truncate text-gray-900">{r.name}</p></td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-gray-600">{srcLabel(r.source)}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right font-medium tabular-nums text-gray-900">{brl(r.totalCents)}</td>
                  <td className="px-3 py-2.5"><Badge tone={pay.tone}>{pay.label}</Badge></td>
                  <td className="px-3 py-2.5">{ful && <Badge tone={ful.tone}>{ful.label}</Badge>}</td>
                  <td className="whitespace-nowrap py-2.5 pl-3 pr-4 text-right text-gray-600">{r.items} {r.items === 1 ? 'item' : 'itens'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="border-t border-gray-100"><Pagination page={page} pageSize={pageSize} total={total} /></div>

      <BulkBar count={sel.size} onClear={() => setSel(new Set())}>
        <button type="button" className={bulkBtn} disabled={!shippable.length} onClick={() => setShip(shippable.map(r => ({ id: r.id, number: r.number, name: r.name, trackingCode: r.trackingCode, trackingUrl: null })))}>
          <Truck className="h-4 w-4" /> <span className="hidden sm:inline">Marcar como</span> enviado{shippable.length !== selected.length && shippable.length ? ` (${shippable.length})` : ''}
        </button>
        <a className={bulkBtn} href={`/admin/pedidos/imprimir/?ids=${selected.map(r => r.id).join(',')}`} target="_blank" rel="noreferrer"><Printer className="h-4 w-4" /> Imprimir</a>
      </BulkBar>
      <ShipModal open={!!ship} orders={ship ?? []} onClose={() => setShip(null)} onDone={() => setSel(new Set())} />
    </>
  );
}
