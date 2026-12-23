'use client';
// Bulk editor: one sentence changes everything that is marked; the table changes one by one. Nothing is saved until "Salvar".
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, CircleCheck, Undo2 } from 'lucide-react';
import { bulkEditAction } from '@/lib/admin/catalog/actions';
import {
  editProduct, nowProduct, opOnVariant, toPayload, variantProblem,
  type BulkOp, type BulkPayload, type BulkProduct, type BulkStatus, type BulkVariant, type Edits, type ProductEdit,
} from '@/lib/admin/catalog/bulk';
import { variantLabel } from '@/lib/colors';
import { brl, discountPercent } from '@/lib/money';
import { Card, cx, inputCls, selectCls } from '../ui/basic';
import { Button, Checkbox, CheckboxLabel, Switch, useRunAction } from '../ui/controls';
import { MoneyInput } from '../ui/editors';
import { useConfirm, useToast } from '../ui/feedback';
import { SaveBar, useUnsavedGuard } from './save-bar';
import { Thumb } from './ui';

const STATUS: { value: BulkStatus; label: string }[] = [{ value: 'active', label: 'À venda' }, { value: 'draft', label: 'Escondido' }, { value: 'archived', label: 'Arquivado' }];
type Extra = 'title' | 'sku' | 'weight';
const EXTRAS: { value: Extra; label: string }[] = [{ value: 'title', label: 'Nome' }, { value: 'sku', label: 'Código (SKU)' }, { value: 'weight', label: 'Peso' }];
type Change = (pid: number, key: string, patch: Partial<Pick<BulkProduct, 'title' | 'status' | 'weightGrams'>>, perVariant?: (v: BulkVariant) => Partial<BulkVariant>) => void;

const plural = (n: number) => `${n} produto${n === 1 ? '' : 's'}`;
/** The value when every variant has the same one; undefined when they differ. */
const same = <T,>(xs: T[]): T | undefined => (xs.every(x => x === xs[0]) ? xs[0] : undefined);

export function BulkEditor({ products }: { products: BulkProduct[] }) {
  const [edits, setEdits] = useState<Edits>({});
  const [past, setPast] = useState<{ key: string; edits: Edits }[]>([]);
  const [marked, setMarked] = useState<Set<number>>(() => new Set(products.map(p => p.id)));
  const [open, setOpen] = useState<Set<number>>(new Set());
  const [extras, setExtras] = useState<Extra[]>([]);
  const [undoSaved, setUndoSaved] = useState<{ payload: BulkPayload; n: number } | null>(null);
  const { run, pending } = useRunAction();
  const confirm = useConfirm();
  const toast = useToast();

  const latest = useRef({ edits, products });
  useEffect(() => { latest.current = { edits, products }; }, [edits, products]);

  /** Typing in the same field counts as one step for "Desfazer". */
  const commit = useCallback((key: string, next: Edits) => {
    const before = latest.current.edits;
    latest.current.edits = next;
    setPast(h => (h.at(-1)?.key === key ? h : [...h.slice(-49), { key, edits: before }]));
    setEdits(next);
  }, []);
  const change = useCallback<Change>((pid, key, patch, perVariant) => {
    const { edits: now, products: list } = latest.current;
    const p = list.find(x => x.id === pid);
    if (!p) return;
    const { [pid]: old, ...rest } = now;
    const e = editProduct(p, old, patch, perVariant);
    commit(key, e ? { ...rest, [pid]: e } : rest);
  }, [commit]);

  const applyAll = (op: BulkOp) => {
    const next: Edits = { ...edits };
    let n = 0;
    for (const p of products) {
      if (!marked.has(p.id)) continue;
      const patch = op.field === 'status' ? { status: op.status } : op.field === 'weight' ? { weightGrams: op.amount } : {};
      const e = editProduct(p, next[p.id], patch, v => opOnVariant(op, v));
      if (JSON.stringify(e) !== JSON.stringify(edits[p.id])) n++;
      if (e) next[p.id] = e; else delete next[p.id];
    }
    if (!n) { toast.success(op.field === 'stock' ? 'Nada mudou. Os produtos marcados já estão assim ou vendem sem contar estoque.' : 'Nada mudou. Os produtos marcados já estão assim.'); return; }
    commit(`all-${past.length}`, next);
  };
  const undo = () => {
    const last = past.at(-1);
    if (!last) return;
    latest.current.edits = last.edits;
    setEdits(last.edits);
    setPast(past.slice(0, -1));
  };
  const reset = () => { latest.current.edits = {}; setEdits({}); setPast([]); };

  const changed = products.filter(p => edits[p.id]);
  useUnsavedGuard(changed.length > 0);
  const problems = useMemo(() => products.flatMap(p => p.variants.map(v => {
    const c = edits[p.id]?.v?.[v.id];
    return { pid: p.id, vid: v.id, kind: variantProblem({ ...v, ...c }, c) };
  })).filter(x => x.kind), [products, edits]);
  const noTitle = changed.some(p => edits[p.id].title !== undefined && !edits[p.id].title!.trim());
  const count = (kind: string) => new Set(problems.filter(x => x.kind === kind).map(x => x.pid)).size;
  const badCompare = count('compare'), badPrice = count('price');

  const dropBadCompare = () => {
    const bad = new Set(problems.filter(x => x.kind === 'compare').map(x => x.vid));
    const next: Edits = { ...edits };
    for (const p of products) if (next[p.id]) {
      const e = editProduct(p, next[p.id], {}, v => (bad.has(v.id) ? { compareAtCents: null } : {}));
      if (e) next[p.id] = e; else delete next[p.id];
    }
    commit(`fix-${past.length}`, next);
  };

  const save = async () => {
    if (problems.length || noTitle) { document.getElementById('bulk-problems')?.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
    // catches "14,90" typed instead of "149,90"
    const cheap = changed.filter(p => p.variants.some(v => { const c = edits[p.id].v?.[v.id]?.priceCents; return c != null && !!v.priceCents && c * 2 < v.priceCents; }));
    if (cheap.length && !(await confirm({
      title: 'Preço caiu mais da metade', message: `${plural(cheap.length)} ${cheap.length === 1 ? 'vai' : 'vão'} custar menos da metade de antes. Exemplo: ${cheap[0].title}. É isso mesmo?`,
      confirmLabel: 'É isso, salvar', cancelLabel: 'Conferir de novo', danger: true,
    }))) return;
    const { save: payload, undo: back } = toPayload(products, edits);
    run(() => bulkEditAction(payload), { onSuccess: () => { setUndoSaved({ payload: back, n: changed.length }); reset(); } });
  };

  const all = marked.size === products.length;
  const cols = ['28px', 'minmax(200px,1fr)', '124px', '124px', '96px', '124px', '104px', ...extras.map(x => (x === 'title' ? '240px' : '120px'))].join(' ');
  const minWidth = 900 + extras.reduce((a, x) => a + (x === 'title' ? 252 : 132), 0);
  const mark = useCallback((pid: number) => setMarked(s => { const n = new Set(s); if (!n.delete(pid)) n.add(pid); return n; }), []);
  const expand = useCallback((pid: number) => setOpen(s => { const n = new Set(s); if (!n.delete(pid)) n.add(pid); return n; }), []);
  const many = products.filter(p => p.variants.length > 1);
  const allOpen = many.length > 0 && many.every(p => open.has(p.id));

  return (
    <div className="space-y-4 pb-10">
      <SaveBar show={changed.length > 0} saving={pending} onSave={save} onDiscard={reset} message={`Falta salvar (${changed.length})`} />

      {undoSaved && !changed.length && (
        <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <CircleCheck className="h-5 w-5 shrink-0" />
          <span className="flex-1">{plural(undoSaved.n)} salvo{undoSaved.n === 1 ? '' : 's'}. Errou alguma coisa?</span>
          <Button size="sm" loading={pending} onClick={() => run(() => bulkEditAction(undoSaved.payload), { success: 'Voltou como estava antes.', onSuccess: () => setUndoSaved(null) })}><Undo2 className="h-3.5 w-3.5" /> Voltar como estava</Button>
        </div>
      )}

      <ApplyPanel products={products} edits={edits} marked={marked} onApply={applyAll} canUndo={past.length > 0} onUndo={undo} />

      {(problems.length > 0 || noTitle) && (
        <div id="bulk-problems" role="alert" className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <span className="min-w-52 flex-1">
            {badPrice > 0 && <span className="block">{plural(badPrice)} sem preço. Preencha os campos em vermelho.</span>}
            {badCompare > 0 && <span className="block">{plural(badCompare)} com o preço antes menor ou igual ao preço de venda.</span>}
            {noTitle && <span className="block">Tem produto sem nome.</span>}
          </span>
          {badCompare > 0 && <Button size="sm" onClick={dropBadCompare}>Tirar o preço antes {badCompare === 1 ? 'dele' : 'deles'}</Button>}
        </div>
      )}

      <Card padded={false} className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-gray-100 px-3 py-3 sm:px-4">
          <label className="flex cursor-pointer items-center gap-2.5 text-sm font-semibold text-gray-900">
            <Checkbox checked={all} indeterminate={marked.size > 0 && !all} onChange={on => setMarked(new Set(on ? products.map(p => p.id) : []))} />
            {marked.size} de {products.length} marcados
          </label>
          <div className="flex flex-wrap items-center gap-1.5 sm:ml-auto">
            <span className="text-xs text-gray-500">Mostrar também:</span>
            {EXTRAS.map(x => {
              const on = extras.includes(x.value);
              return (
                <button key={x.value} type="button" aria-pressed={on} onClick={() => setExtras(on ? extras.filter(y => y !== x.value) : EXTRAS.map(y => y.value).filter(y => y === x.value || extras.includes(y)))}
                  className={cx('h-8 rounded-full border px-3 text-xs font-medium transition', on ? 'border-[#7a2e3f] bg-[#fbf3f4] text-[#5a1f2d]' : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300')}>{x.label}</button>
              );
            })}
            {many.length > 0 && (
              <button type="button" aria-pressed={allOpen} onClick={() => setOpen(allOpen ? new Set() : new Set(many.map(p => p.id)))}
                className={cx('h-8 rounded-full border px-3 text-xs font-medium transition', allOpen ? 'border-[#7a2e3f] bg-[#fbf3f4] text-[#5a1f2d]' : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300')}>Cores e tamanhos</button>
            )}
          </div>
        </div>
        <div className="lg:overflow-x-auto">
          <div className="lg:min-w-[var(--w)]" style={{ '--cols': cols, '--w': `${minWidth}px` } as React.CSSProperties}>
            <div className="hidden items-center gap-3 border-b border-gray-100 bg-gray-50/80 px-4 py-2.5 text-xs font-medium text-gray-500 lg:grid lg:[grid-template-columns:var(--cols)]">
              <span /><span>Produto</span><span>Preço</span><span>Preço antes (riscado)</span><span>Estoque</span><span>Situação</span><span>Vender mesmo sem estoque</span>
              {extras.map(x => <span key={x}>{EXTRAS.find(y => y.value === x)!.label}{x === 'weight' && ' (gramas)'}</span>)}
            </div>
            {products.map(p => <Row key={p.id} product={p} edit={edits[p.id]} marked={marked.has(p.id)} open={open.has(p.id)} extras={extras} change={change} onMark={mark} onExpand={expand} />)}
          </div>
        </div>
      </Card>
    </div>
  );
}

/* ---------------- table ---------------- */

const LINE = 'lg:grid lg:items-center lg:gap-3 lg:px-4 lg:[grid-template-columns:var(--cols)]';
const CELLS = 'grid grid-cols-2 gap-x-3 gap-y-2.5 lg:contents';
const dirtyCls = '[&_input]:!border-[#c9808f] [&_input]:!bg-[#fdf6f7] [&_select]:!border-[#c9808f] [&_select]:!bg-[#fdf6f7]';
const badCls = '[&_input]:!border-red-500 [&_input]:!bg-red-50';

function Cell({ label, dirty, bad, wide, children }: { label: string; dirty?: boolean; bad?: boolean; wide?: boolean; children: React.ReactNode }) {
  return (
    <div className={cx('min-w-0', wide && 'col-span-2 lg:col-span-1', bad ? badCls : dirty && dirtyCls)}>
      <span className="mb-1 block text-xs font-medium text-gray-500 lg:hidden">{label}</span>
      {children}
    </div>
  );
}

/** Whole number field that can be empty while typing. */
function NumberInput({ value, onChange, placeholder, disabled, label }: { value: number | null; onChange: (n: number | null) => void; placeholder?: string; disabled?: boolean; label: string }) {
  return (
    <input inputMode="numeric" value={value ?? ''} placeholder={placeholder} disabled={disabled} aria-label={label} className={inputCls + ' tabular-nums'}
      onChange={e => { const t = e.target.value.replace(/\D/g, '').slice(0, 7); onChange(t ? Math.min(1_000_000, Number(t)) : null); }} />
  );
}

const Row = memo(function Row({ product: p, edit, marked, open, extras, change, onMark, onExpand }: {
  product: BulkProduct; edit?: ProductEdit; marked: boolean; open: boolean; extras: Extra[]; change: Change; onMark: (id: number) => void; onExpand: (id: number) => void;
}) {
  const now = nowProduct(p, edit);
  const vs = now.variants;
  const single = vs.length === 1;
  const touched = (k: keyof BulkVariant) => p.variants.some(v => edit?.v?.[v.id] && k in edit.v[v.id]);
  const problem = (kind: string) => vs.some(v => variantProblem(v, edit?.v?.[v.id]) === kind);
  const price = same(vs.map(v => v.priceCents)), compare = same(vs.map(v => v.compareAtCents));
  const off = price && compare ? discountPercent(price, compare) : 0;
  const sellsAll = vs.every(v => !v.trackStock), sellsSome = vs.some(v => !v.trackStock);
  const total = vs.reduce((a, v) => a + (v.trackStock ? v.stock : 0), 0);
  const set = (key: string, patch: Partial<BulkVariant>) => change(p.id, `${p.id}-${key}`, {}, () => patch);

  return (
    <div className={cx('border-b border-gray-100 last:border-0', !marked && 'bg-gray-50/60')}>
      <div className={cx('px-3 py-3 sm:px-4 lg:py-2.5', LINE)}>
        <div className="mb-3 flex items-center gap-3 lg:contents">
          <Checkbox checked={marked} onChange={() => onMark(p.id)} label={`Marcar ${p.title}`} />
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <Thumb src={p.image} className="h-14 w-10" sizes="40px" />
            <div className="min-w-0">
              <p className="line-clamp-2 text-sm font-medium leading-snug text-gray-900">{now.title}</p>
              {single ? off > 0 && <p className="mt-0.5 text-xs font-medium text-emerald-700">-{off}%</p> : (
                <button type="button" onClick={() => onExpand(p.id)} aria-expanded={open} className="mt-0.5 inline-flex min-h-6 items-center gap-1 text-xs font-medium text-[#7a2e3f] hover:underline">
                  {vs.length} opções <ChevronDown className={cx('h-3.5 w-3.5 transition', open && 'rotate-180')} />
                  {off > 0 && <span className="ml-1 text-emerald-700">-{off}%</span>}
                </button>
              )}
            </div>
          </div>
        </div>
        <div className={CELLS}>
          <Cell label="Preço" dirty={touched('priceCents')} bad={problem('price')}>
            <MoneyInput cents={price ?? null} placeholder={price === undefined ? 'vários' : undefined} onChange={c => set('price', { priceCents: c })} aria-label={`Preço de ${p.title}`} />
          </Cell>
          <Cell label="Preço antes (riscado)" dirty={touched('compareAtCents')} bad={problem('compare')}>
            <MoneyInput cents={compare ?? null} placeholder={compare === undefined ? 'vários' : 'sem'} onChange={c => set('compare', { compareAtCents: c || null })} aria-label={`Preço antes de ${p.title}`} />
          </Cell>
          <Cell label="Estoque" dirty={single && touched('stock')}>
            {single ? <StockInput v={vs[0]} title={p.title} onChange={n => set('stock', { stock: n })} /> : (
              <button type="button" onClick={() => onExpand(p.id)} title="Ver o estoque de cada cor e tamanho"
                className={cx('flex h-10 w-full items-center justify-between gap-1 rounded-lg border px-2.5 text-sm tabular-nums transition hover:border-gray-300', touched('stock') ? 'border-[#c9808f] bg-[#fdf6f7]' : 'border-gray-200 bg-white', !sellsAll && total === 0 ? 'text-red-600' : 'text-gray-900')}>
                {sellsAll ? 'livre' : `${total} un.`}<ChevronDown className={cx('h-3.5 w-3.5 shrink-0 text-gray-400 transition', open && 'rotate-180')} />
              </button>
            )}
          </Cell>
          <Cell label="Situação" dirty={edit?.status !== undefined}>
            <select value={now.status} onChange={e => change(p.id, `${p.id}-status`, { status: e.target.value as BulkStatus })} aria-label={`Situação de ${p.title}`} className={selectCls + ' w-full'}>
              {STATUS.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </Cell>
          <SellCell label="Vender mesmo sem estoque" on={sellsAll} mixed={sellsSome && !sellsAll} dirty={touched('trackStock')} title={p.title} onChange={on => set('sell', { trackStock: !on })} />
          {extras.map(x => x === 'title' ? (
            <Cell key={x} label="Nome" wide dirty={edit?.title !== undefined} bad={!now.title.trim()}>
              <input value={now.title} maxLength={200} onChange={e => change(p.id, `${p.id}-title`, { title: e.target.value })} aria-label={`Nome de ${p.title}`} className={inputCls} />
            </Cell>
          ) : x === 'weight' ? (
            <Cell key={x} label="Peso (gramas)" dirty={edit?.weightGrams !== undefined}>
              <NumberInput value={now.weightGrams} placeholder="300" onChange={n => change(p.id, `${p.id}-weight`, { weightGrams: n })} label={`Peso de ${p.title}`} />
            </Cell>
          ) : (
            <Cell key={x} label="Código (SKU)" dirty={single && touched('sku')}>
              {single ? <SkuInput v={vs[0]} title={p.title} onChange={s => set('sku', { sku: s })} />
                : <button type="button" onClick={() => onExpand(p.id)} className="flex h-10 items-center text-xs font-medium text-[#7a2e3f] hover:underline">ver opções</button>}
            </Cell>
          ))}
        </div>
      </div>

      {open && !single && (
        <div className="border-t border-gray-100 bg-[#faf7f7]">
          {vs.map(v => {
            const e = edit?.v?.[v.id], bad = variantProblem(v, e);
            const name = variantLabel(v.title.split(' / ')), full = `${p.title}, ${name}`;
            const setOne = (key: string, patch: Partial<BulkVariant>) => change(p.id, `${v.id}-v-${key}`, {}, x => (x.id === v.id ? patch : {}));
            return (
              <div key={v.id} className={cx('border-b border-gray-100 px-3 py-3 last:border-0 sm:px-4 lg:py-1.5', LINE)}>
                <p className="mb-2 text-sm font-medium text-gray-700 lg:col-span-2 lg:mb-0 lg:pl-[92px]">{name}</p>
                <div className={CELLS}>
                  <Cell label="Preço" dirty={!!e && 'priceCents' in e} bad={bad === 'price'}><MoneyInput cents={v.priceCents} onChange={c => setOne('price', { priceCents: c })} aria-label={`Preço de ${full}`} /></Cell>
                  <Cell label="Preço antes (riscado)" dirty={!!e && 'compareAtCents' in e} bad={bad === 'compare'}><MoneyInput cents={v.compareAtCents} placeholder="sem" onChange={c => setOne('compare', { compareAtCents: c || null })} aria-label={`Preço antes de ${full}`} /></Cell>
                  <Cell label="Estoque" dirty={!!e && 'stock' in e}><StockInput v={v} title={full} onChange={n => setOne('stock', { stock: n })} /></Cell>
                  <span className="hidden lg:block" />
                  <SellCell label="Vender sem estoque" on={!v.trackStock} dirty={!!e && 'trackStock' in e} title={full} onChange={on => setOne('sell', { trackStock: !on })} />
                  {extras.map(x => x === 'sku'
                    ? <Cell key={x} label="Código (SKU)" dirty={!!e && 'sku' in e}><SkuInput v={v} title={full} onChange={s => setOne('sku', { sku: s })} /></Cell>
                    : <span key={x} className="hidden lg:block" />)}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
});

function StockInput({ v, title, onChange }: { v: BulkVariant; title: string; onChange: (n: number) => void }) {
  if (!v.trackStock) return <span className="flex h-10 items-center rounded-lg border border-gray-200 bg-gray-50 px-3 text-sm text-gray-500" title="Vende sem contar estoque">livre</span>;
  return <NumberInput value={v.stock} onChange={n => onChange(n ?? 0)} label={`Estoque de ${title}`} />;
}

const SkuInput = ({ v, title, onChange }: { v: BulkVariant; title: string; onChange: (s: string | null) => void }) =>
  <input value={v.sku ?? ''} maxLength={80} onChange={e => onChange(e.target.value || null)} aria-label={`Código de ${title}`} className={inputCls} />;

function SellCell({ label, on, mixed, dirty, title, onChange }: { label: string; on: boolean; mixed?: boolean; dirty: boolean; title: string; onChange: (on: boolean) => void }) {
  return (
    <div className="col-span-2 flex min-h-10 items-center justify-between gap-2 lg:col-span-1 lg:justify-start">
      <span className="text-sm text-gray-700 lg:hidden">{label}</span>
      <Switch checked={on} onChange={onChange} aria-label={`Vender ${title} mesmo sem estoque`}
        label={<span className={cx('w-12 text-xs', dirty ? 'font-semibold text-[#7a2e3f]' : 'text-gray-500')}>{on ? 'Sim' : mixed ? 'Alguns' : 'Não'}</span>} />
    </div>
  );
}

/* ---------------- "change all at once" ---------------- */

const FIELDS: { value: BulkOp['field']; label: string }[] = [
  { value: 'price', label: 'Preço' }, { value: 'compare', label: 'Preço antes (riscado)' }, { value: 'stock', label: 'Estoque' },
  { value: 'sell', label: 'Vender sem estoque' }, { value: 'status', label: 'Situação' }, { value: 'weight', label: 'Peso' },
];

function ApplyPanel({ products, edits, marked, onApply, canUndo, onUndo }: {
  products: BulkProduct[]; edits: Edits; marked: Set<number>; onApply: (op: BulkOp) => void; canUndo: boolean; onUndo: () => void;
}) {
  const [field, setField] = useState<BulkOp['field']>('price');
  const [priceHow, setPriceHow] = useState<'set' | 'up' | 'down'>('down');
  const [unit, setUnit] = useState<'pct' | 'brl'>('pct');
  const [ending, setEnding] = useState<number | null>(90);
  const [strike, setStrike] = useState(true);
  const [compareHow, setCompareHow] = useState<'set' | 'above' | 'clear'>('set');
  const [stockHow, setStockHow] = useState<'set' | 'add' | 'sub'>('set');
  const [sell, setSell] = useState(true);
  const [status, setStatus] = useState<BulkStatus>('active');
  const [money, setMoney] = useState<number | null>(null);
  const [pct, setPct] = useState<number | null>(null);
  const [units, setUnits] = useState<number | null>(null);

  const op = ((): BulkOp | null => {
    if (field === 'price') {
      if (priceHow === 'set') return money ? { field, how: 'set', unit: 'brl', amount: money, ending: null, strike: false } : null;
      const amount = unit === 'pct' ? pct : money;
      return amount && !(priceHow === 'down' && unit === 'pct' && amount >= 100) ? { field, how: priceHow, unit, amount, ending, strike } : null;
    }
    if (field === 'compare') {
      if (compareHow === 'clear') return { field, how: 'clear', amount: 0 };
      const amount = compareHow === 'above' ? pct : money;
      return amount ? { field, how: compareHow, amount } : null;
    }
    if (field === 'stock') return units != null ? { field, how: stockHow, amount: units } : null;
    if (field === 'sell') return { field, on: sell };
    if (field === 'status') return { field, status };
    return units != null ? { field, amount: units } : null;
  })();

  // example with the first marked product
  const first = products.find(p => marked.has(p.id));
  const example = (() => {
    if (!op || !first || (op.field !== 'price' && op.field !== 'compare')) return null;
    const v = nowProduct(first, edits[first.id]).variants[0];
    if (!v?.priceCents) return null;
    const after = { ...v, ...opOnVariant(op, v) };
    return { title: first.title, before: v.priceCents, beforeCompare: v.compareAtCents, price: after.priceCents ?? 0, compare: after.compareAtCents };
  })();

  const pick = selectCls + ' w-full sm:w-auto';
  const percent = (
    <div className="relative w-full sm:w-28">
      <NumberInput value={pct} onChange={setPct} placeholder="10" label="Porcentagem" />
      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-gray-400">%</span>
    </div>
  );
  const reais = <MoneyInput cents={money} onChange={setMoney} placeholder="0,00" className="w-full sm:w-32" aria-label="Valor em reais" />;

  return (
    <Card padded={false}>
      <div className="flex items-center justify-between gap-3 px-4 pt-4">
        <h2 className="text-base font-semibold text-gray-900">Mudar todos de uma vez</h2>
        {canUndo && <Button size="sm" onClick={onUndo}><Undo2 className="h-3.5 w-3.5" /> Desfazer</Button>}
      </div>
      <div className="flex gap-1.5 overflow-x-auto px-4 pb-1 pt-3 [scrollbar-width:none]" role="radiogroup" aria-label="O que mudar">
        {FIELDS.map(f => (
          <button key={f.value} type="button" role="radio" aria-checked={field === f.value} onClick={() => setField(f.value)}
            className={cx('h-9 shrink-0 rounded-full border px-3.5 text-sm font-medium transition', field === f.value ? 'border-[#7a2e3f] bg-[#7a2e3f] text-white' : 'border-gray-200 bg-white text-gray-700 hover:border-gray-300')}>{f.label}</button>
        ))}
      </div>
      <form className="space-y-3 p-4 pt-3" onSubmit={e => { e.preventDefault(); if (op && marked.size) { onApply(op); setMoney(null); setPct(null); setUnits(null); } }}>
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          {field === 'price' && <>
            <select value={priceHow} onChange={e => setPriceHow(e.target.value as 'set')} className={pick} aria-label="Como mudar o preço">
              <option value="down">Diminuir</option><option value="up">Aumentar</option><option value="set">Deixar todos em</option>
            </select>
            {priceHow === 'set' ? reais : <>
              <select value={unit} onChange={e => setUnit(e.target.value as 'pct')} className={pick} aria-label="Porcentagem ou reais"><option value="pct">por cento (%)</option><option value="brl">reais (R$)</option></select>
              {unit === 'pct' ? percent : reais}
              <select value={ending ?? ''} onChange={e => setEnding(e.target.value === '' ? null : Number(e.target.value))} className={pick} aria-label="Final do preço">
                <option value={90}>terminar em ,90</option><option value={99}>terminar em ,99</option><option value={0}>terminar em ,00</option><option value="">não arredondar</option>
              </select>
            </>}
          </>}
          {field === 'compare' && <>
            <select value={compareHow} onChange={e => setCompareHow(e.target.value as 'set')} className={pick} aria-label="Como mudar o preço antes">
              <option value="set">Deixar todos em</option><option value="above">Acima do preço de venda em</option><option value="clear">Tirar de todos</option>
            </select>
            {compareHow === 'set' ? reais : compareHow === 'above' ? percent : null}
          </>}
          {field === 'stock' && <>
            <select value={stockHow} onChange={e => setStockHow(e.target.value as 'set')} className={pick} aria-label="Como mudar o estoque">
              <option value="set">Deixar cada opção com</option><option value="add">Somar em cada opção</option><option value="sub">Tirar de cada opção</option>
            </select>
            <div className="w-full sm:w-28"><NumberInput value={units} onChange={setUnits} placeholder="10" label="Quantidade de peças" /></div>
          </>}
          {field === 'sell' && (
            <select value={sell ? '1' : '0'} onChange={e => setSell(e.target.value === '1')} className={pick} aria-label="Vender mesmo sem estoque">
              <option value="1">Sim, vender mesmo sem estoque</option><option value="0">Não, parar quando acabar</option>
            </select>
          )}
          {field === 'status' && (
            <select value={status} onChange={e => setStatus(e.target.value as BulkStatus)} className={pick} aria-label="Situação">{STATUS.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}</select>
          )}
          {field === 'weight' && <div className="w-full sm:w-36"><NumberInput value={units} onChange={setUnits} placeholder="300 gramas" label="Peso em gramas" /></div>}
          <Button type="submit" variant="primary" disabled={!op || !marked.size} className="sm:ml-auto">{marked.size ? `Aplicar em ${plural(marked.size)}` : 'Marque algum produto'}</Button>
        </div>
        {field === 'price' && priceHow === 'down' && <CheckboxLabel checked={strike} onChange={setStrike}>Mostrar o preço de agora riscado (de / por)</CheckboxLabel>}
        {example && (
          <p className="text-sm text-gray-600">Exemplo: {example.title}, de {example.beforeCompare ? <><s className="text-gray-400">{brl(example.beforeCompare)}</s> </> : null}{brl(example.before)} para{' '}
            {example.compare ? <><s className="text-gray-400">{brl(example.compare)}</s> </> : null}<strong className="text-gray-900">{brl(example.price)}</strong></p>
        )}
        {field === 'compare' && compareHow !== 'clear' && <p className="text-xs text-gray-500">Use um preço que você já cobrou de verdade. Desconto inventado pode dar problema com o Procon.</p>}
        {field === 'stock' && <p className="text-xs text-gray-500">Vale para cada cor e tamanho, não para o total do produto.</p>}
        {field === 'sell' && <p className="text-xs text-gray-500">{sell ? 'A cliente compra mesmo com zero peças. A loja para de contar o estoque desses produtos.' : 'A loja volta a contar o estoque e mostra “Esgotado” quando chegar a zero.'}</p>}
      </form>
    </Card>
  );
}
