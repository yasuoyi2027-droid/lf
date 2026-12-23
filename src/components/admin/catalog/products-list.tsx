'use client';
// Products list: tabs, search, collection filter, bulk actions and quick edit of price/stock.
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import { Archive, ArrowUpDown, Copy, ExternalLink, Eye, EyeOff, FolderPlus, FolderTree, Minus, PackageSearch, Pencil, Plus, Search, TableProperties, Trash2, X } from 'lucide-react';
import { brl, discountPercent } from '@/lib/money';
import { deleteProductsAction, duplicateProductAction, setProductsStatusAction } from '@/lib/admin/actions/products';
import { addProductsToCollectionAction, quickEditVariantsAction } from '@/lib/admin/catalog/actions';
import type { CollectionChoice, ListRow, ProductTab } from '@/lib/admin/catalog/queries';
import { btn, cx, inputCls } from '../ui/basic';
import { Button, Checkbox, Spinner, useQueryParams, useRunAction } from '../ui/controls';
import { useConfirm } from '../ui/feedback';
import { MoneyInput } from '../ui/editors';
import { Pill, Popover, Select, StatusPill, Thumb } from './ui';

const TABS: { value: ProductTab; label: string }[] = [
  { value: 'all', label: 'Todos' },
  { value: 'active', label: 'À venda' },
  { value: 'draft', label: 'Escondidos' },
  { value: 'soldout', label: 'Esgotados' },
  { value: 'archived', label: 'Arquivados' },
];

const priceText = (r: ListRow) => r.price == null ? '—' : r.maxPrice != null && r.maxPrice !== r.price ? `${brl(r.price)} – ${brl(r.maxPrice)}` : brl(r.price);

export function ProductsToolbar({ tab, counts, collections }: { tab: ProductTab; counts: Record<ProductTab, number>; collections: CollectionChoice[] }) {
  const { sp, set, pending } = useQueryParams();
  const [q, setQ] = useState(sp.get('q') ?? '');
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const t = setTimeout(() => set({ q: q.trim() || null }), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);
  const col = sp.get('col');
  return (
    <>
      <div className="flex gap-1 overflow-x-auto border-b border-gray-200 px-2 pt-1 sm:px-3">
        {TABS.map(t => {
          const on = tab === t.value;
          return (
            <button key={t.value} type="button" onClick={() => set({ tab: t.value === 'all' ? null : t.value })}
              className={cx('relative flex shrink-0 items-center gap-1.5 px-3 py-3 text-sm font-medium transition', on ? 'text-gray-900' : 'text-gray-500 hover:text-gray-800')}>
              {t.label}
              <span className={cx('rounded-full px-1.5 py-px text-[11px] tabular-nums', on ? 'bg-gray-900 text-white' : t.value === 'soldout' && counts.soldout ? 'bg-red-50 text-red-700' : 'bg-gray-100 text-gray-600')}>{counts[t.value]}</span>
              {on && <motion.span layoutId="prod-tab" className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-gray-900" />}
            </button>
          );
        })}
      </div>
      <div className="flex flex-col gap-2 border-b border-gray-100 p-3 sm:px-4 md:flex-row">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Procurar produto pelo nome" aria-label="Procurar produto" className={inputCls + ' !h-11 pl-9 pr-9 text-[15px]'} />
          {pending ? <Spinner className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400" /> : q && (
            <button type="button" onClick={() => setQ('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700" aria-label="Limpar busca"><X className="h-4 w-4" /></button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2 md:flex">
          <Select<string | null> className="md:w-56 [&>button]:!h-11" value={col} onChange={v => set({ col: v })} searchable label="Filtrar por coleção" width="w-72"
            icon={<FolderTree className="h-4 w-4 shrink-0 text-gray-400" />}
            options={[{ value: null, label: 'Todas as coleções' }, ...collections.map(c => ({ value: String(c.id), label: c.title, depth: c.depth }))]} />
          <Select<string | null> className="md:w-48 [&>button]:!h-11" value={sp.get('ordem')} onChange={v => set({ ordem: v })} label="Ordenar" align="right" width="w-60"
            icon={<ArrowUpDown className="h-4 w-4 shrink-0 text-gray-400" />}
            options={[
              { value: null, label: 'Ordem da loja' }, { value: 'titulo', label: 'Nome (A a Z)' }, { value: 'preco', label: 'Menor preço' },
              { value: 'estoque', label: 'Menos estoque' }, { value: 'vendidos', label: 'Mais vendidos' },
            ]} />
        </div>
      </div>
    </>
  );
}

export function ProductsList({ rows, collections, total, allHref }: { rows: ListRow[]; collections: CollectionChoice[]; total: number; allHref: string }) {
  const [sel, setSel] = useState<number[]>([]);
  const { run, pending } = useRunAction();
  const confirm = useConfirm();
  const router = useRouter();
  const ids = rows.map(r => r.id);
  const valid = sel.filter(id => ids.includes(id));
  const all = rows.length > 0 && valid.length === rows.length;
  const toggle = (id: number) => setSel(s => (s.includes(id) ? s.filter(x => x !== id) : [...s, id]));
  const colName = new Map(collections.map(c => [c.id, c.title]));
  const done = { onSuccess: () => setSel([]) };

  return (
    <div className="relative">
      <AnimatePresence initial={false}>
        {valid.length > 0 && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="sticky top-14 z-10 overflow-hidden">
            <div className="flex flex-wrap items-center gap-2 border-b border-[#dcaeb5]/50 bg-[#fbf3f4] px-3 py-2.5 sm:px-4">
              <Checkbox checked={all} indeterminate={!all} onChange={on => setSel(on ? ids : [])} label="Marcar todos" />
              <span className="mr-auto text-sm font-semibold text-[#5a1f2d]">{valid.length} marcado{valid.length > 1 ? 's' : ''}
                {all && total > rows.length && <Link href={allHref} className="ml-2 font-medium underline underline-offset-2">Editar os {total} da lista toda</Link>}</span>
              <Link href={`/admin/produtos/em-massa/?ids=${valid.join(',')}`} className={btn('primary', 'sm')}><TableProperties className="h-3.5 w-3.5" /> Editar em massa</Link>
              <Button size="sm" loading={pending} onClick={() => run(() => setProductsStatusAction(valid, 'active'), done)}><Eye className="h-3.5 w-3.5" /> Pôr à venda</Button>
              <Button size="sm" loading={pending} onClick={() => run(() => setProductsStatusAction(valid, 'draft'), done)}><EyeOff className="h-3.5 w-3.5" /> Esconder</Button>
              <AddToCollection collections={collections} onPick={cid => run(() => addProductsToCollectionAction(valid, cid), done)} />
              <Button size="sm" loading={pending} onClick={() => run(() => setProductsStatusAction(valid, 'archived'), done)}><Archive className="h-3.5 w-3.5" /> Arquivar</Button>
              <Button size="sm" variant="danger" loading={pending} onClick={async () => {
                if (await confirm({ title: `Apagar ${valid.length} produto${valid.length > 1 ? 's' : ''}?`, message: 'Eles somem da loja e do painel para sempre. Pedidos antigos continuam com nome e preço. Se talvez precise depois, use “Arquivar”.', confirmLabel: 'Apagar', danger: true }))
                  run(() => deleteProductsAction(valid), done);
              }}><Trash2 className="h-3.5 w-3.5" /> Apagar</Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* header (desktop) */}
      <div className="hidden grid-cols-[28px_minmax(0,1fr)_110px_150px_150px_76px] items-center gap-3 border-b border-gray-100 bg-gray-50/80 px-4 py-2.5 text-xs font-medium text-gray-500 md:grid">
        <Checkbox checked={all} indeterminate={valid.length > 0 && !all} onChange={on => setSel(on ? ids : [])} label="Marcar todos" />
        <span>Produto</span><span>Situação</span><span>Estoque</span><span>Preço</span><span />
      </div>

      <ul>
        {rows.map(r => {
          const on = valid.includes(r.id);
          const chips = r.collectionIds.map(id => colName.get(id)).filter((x): x is string => !!x);
          return (
            <li key={r.id} className={cx('group border-b border-gray-100 transition last:border-0', on ? 'bg-[#dcaeb5]/10' : 'hover:bg-gray-50/70')}>
              <div className="grid grid-cols-[28px_minmax(0,1fr)] items-center gap-x-3 gap-y-2 px-3 py-3 sm:px-4 md:grid-cols-[28px_minmax(0,1fr)_110px_150px_150px_76px]">
                <Checkbox checked={on} onChange={() => toggle(r.id)} label={`Marcar ${r.title}`} />
                <Link href={`/admin/produtos/${r.id}/`} className="flex min-w-0 items-center gap-3">
                  <Thumb src={r.image} className={cx('h-16 w-12', r.status !== 'active' && 'opacity-70')} sizes="48px" />
                  <span className="min-w-0">
                    <span className="line-clamp-2 text-[15px] font-medium leading-snug text-gray-900 group-hover:underline">{r.title}</span>
                    <span className="mt-1 flex flex-wrap items-center gap-1">
                      <span className="text-xs text-gray-500">{r.variants > 1 ? `${r.variants} variações` : 'Opção única'}</span>
                      {chips.slice(0, 2).map(t => <span key={t} className="hidden max-w-[10rem] truncate rounded-md bg-gray-100 px-1.5 py-px text-[11px] text-gray-600 sm:inline">{t}</span>)}
                      {chips.length > 2 && <span className="hidden rounded-md bg-gray-100 px-1.5 py-px text-[11px] text-gray-500 sm:inline">+{chips.length - 2}</span>}
                    </span>
                  </span>
                </Link>
                <div className="col-start-2 -ml-1 flex flex-wrap items-center sm:ml-0 sm:gap-2 md:contents">
                  <span className="md:block"><StatusPill status={r.status} /></span>
                  <StockEdit row={r} />
                  <PriceEdit row={r} />
                  <div className="ml-auto hidden items-center justify-end gap-0.5 sm:flex md:ml-0">
                    {r.status === 'active' && (
                      <a href={`/produtos/${r.handle}/`} target="_blank" rel="noreferrer" title="Ver na loja" aria-label={`Ver ${r.title} na loja`}
                        className="grid h-9 w-9 place-items-center rounded-lg text-gray-400 transition hover:bg-gray-100 hover:text-gray-800 md:opacity-0 md:group-hover:opacity-100"><ExternalLink className="h-4 w-4" /></a>
                    )}
                    <button type="button" title="Fazer uma cópia" aria-label={`Fazer uma cópia de ${r.title}`} disabled={pending}
                      onClick={() => run(() => duplicateProductAction(r.id), { onSuccess: id => id && router.push(`/admin/produtos/${id}/`) })}
                      className="grid h-9 w-9 place-items-center rounded-lg text-gray-400 transition hover:bg-gray-100 hover:text-gray-800 md:opacity-0 md:group-hover:opacity-100"><Copy className="h-4 w-4" /></button>
                  </div>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function AddToCollection({ collections, onPick }: { collections: CollectionChoice[]; onPick: (id: number) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <Button size="sm" onClick={() => setOpen(o => !o)}><FolderPlus className="h-3.5 w-3.5" /> Pôr numa coleção</Button>
      <Popover open={open} onClose={() => setOpen(false)} width="w-72">
        <p className="px-2.5 pb-1.5 pt-1 text-xs font-medium text-gray-500">Em qual coleção?</p>
        <ul className="max-h-72 overflow-y-auto">
          {collections.map(c => (
            <li key={c.id}>
              <button type="button" onClick={() => { setOpen(false); onPick(c.id); }} style={{ paddingLeft: 10 + c.depth * 16 }}
                className="flex w-full items-center gap-2 rounded-lg py-2 pr-2.5 text-left text-sm text-gray-700 hover:bg-gray-100">
                <span className="truncate">{c.title}</span><span className="ml-auto text-xs tabular-nums text-gray-400">{c.total}</span>
              </button>
            </li>
          ))}
        </ul>
      </Popover>
    </div>
  );
}

/* ---------------- quick edit ---------------- */

function StockEdit({ row }: { row: ListRow }) {
  const [open, setOpen] = useState(false);
  const tracked = row.variantList.filter(v => v.trackStock);
  const [vals, setVals] = useState<Record<number, number>>({});
  const { run, pending } = useRunAction();
  const begin = () => { setVals(Object.fromEntries(row.variantList.map(v => [v.id, Math.max(0, v.stock)]))); setOpen(true); };
  const changed = tracked.filter(v => vals[v.id] !== undefined && vals[v.id] !== Math.max(0, v.stock));
  const color = row.untracked && row.stock <= 0 ? 'text-sky-700' : row.stock <= 0 ? 'text-red-600' : row.stock <= 2 ? 'text-orange-600' : 'text-gray-800';
  return (
    <div className="relative">
      <button type="button" onClick={() => (open ? setOpen(false) : begin())} title="Mudar estoque"
        className={cx('inline-flex h-9 items-center gap-1.5 rounded-lg px-2 text-sm transition hover:bg-gray-100', color)}>
        {row.untracked && row.stock <= 0 ? <span className="font-medium">Sob encomenda</span>
          : row.stock <= 0 ? <span className="font-semibold">Esgotado</span>
          : <><span className="font-semibold tabular-nums">{row.stock}</span><span className="text-xs text-gray-500"><span className="sm:hidden">un.</span><span className="hidden sm:inline">em estoque</span></span></>}
        <Pencil className="h-3 w-3 text-gray-300 group-hover:text-gray-400" />
      </button>
      <Popover open={open} onClose={() => setOpen(false)} width="w-80" className="p-3">
        <p className="mb-2 text-sm font-semibold text-gray-900">Quantas peças você tem?</p>
        {tracked.length === 0 ? <p className="text-sm text-gray-500">Este produto vende mesmo sem estoque. Para mudar, marque ele e clique em “Editar em massa”.</p> : (
          <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
            {tracked.map(v => (
              <div key={v.id} className="flex items-center justify-between gap-2">
                <span className="truncate text-sm text-gray-700">{v.title || 'Estoque'}</span>
                <Stepper value={vals[v.id] ?? 0} onChange={n => setVals(s => ({ ...s, [v.id]: n }))} label={`Estoque de ${v.title || row.title}`} />
              </div>
            ))}
          </div>
        )}
        <div className="mt-3 flex justify-end gap-2">
          <Button size="sm" onClick={() => setOpen(false)}>Cancelar</Button>
          <Button size="sm" variant="primary" loading={pending} disabled={!changed.length}
            onClick={() => run(() => quickEditVariantsAction(row.id, changed.map(v => ({ variantId: v.id, stock: vals[v.id] }))), { onSuccess: () => setOpen(false) })}>Salvar</Button>
        </div>
      </Popover>
    </div>
  );
}

export function Stepper({ value, onChange, label }: { value: number; onChange: (n: number) => void; label: string }) {
  return (
    <span className="inline-flex h-9 items-center overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm">
      <button type="button" onClick={() => onChange(Math.max(0, value - 1))} className="grid h-full w-8 place-items-center text-gray-500 hover:bg-gray-50" aria-label="Menos um"><Minus className="h-3.5 w-3.5" /></button>
      <input inputMode="numeric" value={value} onChange={e => onChange(Math.min(1_000_000, Number(e.target.value.replace(/\D/g, '') || 0)))} aria-label={label}
        className={cx('h-full w-12 border-x border-gray-200 text-center text-sm tabular-nums outline-none focus:bg-[#dcaeb5]/10', value === 0 && 'text-red-600')} />
      <button type="button" onClick={() => onChange(value + 1)} className="grid h-full w-8 place-items-center text-gray-500 hover:bg-gray-50" aria-label="Mais um"><Plus className="h-3.5 w-3.5" /></button>
    </span>
  );
}

function PriceEdit({ row }: { row: ListRow }) {
  const [open, setOpen] = useState(false);
  const [price, setPrice] = useState<number | null>(null);
  const [compare, setCompare] = useState<number | null>(null);
  const { run, pending } = useRunAction();
  const begin = () => { setPrice(row.price); setCompare(row.compareAt); setOpen(true); };
  const off = price != null && compare != null ? discountPercent(price, compare) : 0;
  const bad = compare != null && compare > 0 && price != null && compare <= price;
  const discount = row.compareAt != null && row.price != null ? discountPercent(row.price, row.compareAt) : 0;
  return (
    <div className="relative">
      <button type="button" onClick={() => (open ? setOpen(false) : begin())} title="Mudar preço"
        className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2 text-sm text-gray-900 transition hover:bg-gray-100">
        <span className="font-semibold tabular-nums">{priceText(row)}</span>
        {discount > 0 && <Pill tone="teal">-{discount}%</Pill>}
        <Pencil className="h-3 w-3 text-gray-300 group-hover:text-gray-400" />
      </button>
      <Popover open={open} onClose={() => setOpen(false)} width="w-80" align="right" className="p-3">
        <p className="mb-0.5 text-sm font-semibold text-gray-900">Mudar preço</p>
        <p className="mb-3 text-xs text-gray-500">{row.variants > 1 ? `Vale para as ${row.variants} variações. Para preços diferentes, abra o produto.` : 'Preço que a cliente paga.'}</p>
        <div className="grid grid-cols-2 gap-2">
          <label className="text-xs font-medium text-gray-700">Preço<MoneyInput cents={price} onChange={setPrice} className="mt-1" /></label>
          <label className="text-xs font-medium text-gray-700">Preço antes (riscado)<MoneyInput cents={compare} onChange={setCompare} className="mt-1" placeholder="opcional" /></label>
        </div>
        {bad ? <p className="mt-2 text-xs text-red-600">O preço riscado precisa ser maior que o preço.</p>
          : off > 0 && <p className="mt-2 text-xs font-medium text-emerald-700">A cliente vê {off}% de desconto.</p>}
        <div className="mt-3 flex justify-end gap-2">
          <Button size="sm" onClick={() => setOpen(false)}>Cancelar</Button>
          <Button size="sm" variant="primary" loading={pending} disabled={price == null || bad}
            onClick={() => run(() => quickEditVariantsAction(row.id, row.variantList.map(v => ({ variantId: v.id, priceCents: price!, compareAtCents: compare || null }))), { onSuccess: () => setOpen(false) })}>Salvar</Button>
        </div>
      </Popover>
    </div>
  );
}

export function ProductsEmpty({ filtered }: { filtered: boolean }) {
  return (
    <div className="flex flex-col items-center px-6 py-16 text-center">
      <span className="mb-4 grid h-16 w-16 place-items-center rounded-2xl bg-[#dcaeb5]/25 text-[#66253a]"><PackageSearch className="h-8 w-8" strokeWidth={1.5} /></span>
      <h2 className="text-lg font-semibold text-gray-900">{filtered ? 'Nenhum produto encontrado' : 'Nenhum produto ainda'}</h2>
      <p className="mt-1 max-w-sm text-sm text-gray-500">{filtered ? 'Tente outro nome ou clique em “Todos”.' : 'Cadastre o primeiro produto da loja. Leva menos de um minuto.'}</p>
      {filtered
        ? <Link href="/admin/produtos/" className="mt-6 inline-flex h-11 items-center rounded-xl border border-gray-200 bg-white px-5 text-sm font-medium shadow-sm hover:bg-gray-50">Ver todos</Link>
        : <Link href="/admin/produtos/novo/" className="mt-6 inline-flex h-11 items-center gap-2 rounded-xl bg-[#7a2e3f] px-5 text-[15px] font-semibold text-white shadow-sm hover:bg-[#7a2e3f]"><Plus className="h-5 w-5" /> Adicionar produto</Link>}
    </div>
  );
}
