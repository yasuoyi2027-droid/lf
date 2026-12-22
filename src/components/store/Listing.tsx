'use client';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { createContext, useContext, useState, useTransition } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { swatch } from '@/lib/colors';
import { ChevDown, FilterIc, SortIc } from './icons';
import { useEscape, useLockScroll } from './useLockScroll';

type Ctx = { pending: boolean; update: (fn: (p: URLSearchParams) => void) => void };
const C = createContext<Ctx>({ pending: false, update: () => {} });
const useListing = () => useContext(C);

export const SORT_OPTIONS: [string, string][] = [
  ['price-ascending', 'Preço: menor ao maior'], ['price-descending', 'Preço: maior ao menor'], ['alpha-ascending', 'A - Z'], ['alpha-descending', 'Z - A'],
  ['created-descending', 'Mais novo ao mais antigo'], ['created-ascending', 'Mais antigo ao mais novo'], ['best-selling', 'Mais vendidos'], ['user', 'Destaque'],
];

/** Holds the URL-driven listing state: every filter/sort change is a shareable URL (router.push without scroll). */
export function ListingShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  const update = (fn: (p: URLSearchParams) => void) => {
    const next = new URLSearchParams(params.toString());
    fn(next);
    next.delete('mpage');
    const qs = next.toString();
    start(() => router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  };
  return <C.Provider value={{ pending, update }}>{children}</C.Provider>;
}

export function GridArea({ children }: { children: React.ReactNode }) {
  const { pending } = useListing();
  return <div className={pending ? 'pending-dim' : ''} style={{ transition: 'opacity .2s' }} aria-busy={pending}>{children}</div>;
}

export function SortSelect({ value }: { value: string }) {
  const { update } = useListing();
  return (
    <div className="sort">
      <select value={value} aria-label="Ordenar por" onChange={e => { const v = e.target.value; update(p => p.set('sort_by', v)); }}>
        {SORT_OPTIONS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
      <SortIc />
    </div>
  );
}

export type FilterProps = {
  facets: { colors: [string, number][]; sizes: [string, number][] };
  current: { colors: string[]; sizes: string[]; min: string; max: string };
  categories: { title: string; href: string; on: boolean }[];
};

function Group({ title, children, initialOpen = true }: { title: string; children: React.ReactNode; initialOpen?: boolean }) {
  const [open, setOpen] = useState(initialOpen);
  return (
    <div className={'f-group' + (open ? '' : ' closed')}>
      <button type="button" className="f-h" onClick={() => setOpen(o => !o)} aria-expanded={open}>{title}<ChevDown c="#000" s={14} /></button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.25, ease: [0.4, 0, 0.2, 1] }} style={{ overflow: 'hidden' }}>
            {children}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function FilterPanel({ facets, current, categories }: FilterProps) {
  const { update } = useListing();
  const [more, setMore] = useState(false);
  const [min, setMin] = useState(current.min);
  const [max, setMax] = useState(current.max);
  // follow the URL when a chip / "Limpar filtros" / back button changes the price range
  const [seen, setSeen] = useState(current.min + '|' + current.max);
  if (seen !== current.min + '|' + current.max) { setSeen(current.min + '|' + current.max); setMin(current.min); setMax(current.max); }
  const toggle = (key: 'cor' | 'tam', v: string, on: boolean) => update(p => {
    const vals = p.getAll(key).filter(x => x !== v);
    p.delete(key);
    (on ? [...vals, v] : vals).forEach(x => p.append(key, x));
  });
  const colors = more ? facets.colors : facets.colors.slice(0, 8);
  return (
    <>
      {categories.length > 0 && (
        <Group title="Categorias">
          <div className="f-cats">{categories.map(c => <Link key={c.href} href={c.href} className={c.on ? 'on' : ''}>{c.title}</Link>)}</div>
        </Group>
      )}
      {facets.colors.length > 0 && (
        <Group title="Cor">
          {colors.map(([v, n]) => (
            <label className="f-opt" key={v}>
              <input type="checkbox" checked={current.colors.includes(v)} onChange={e => toggle('cor', v, e.target.checked)} />
              <span>{v} ({n})</span>
              {swatch(v) && <span className="dot" style={{ background: swatch(v)! }} />}
            </label>
          ))}
          {facets.colors.length > 8 && !more && <button type="button" className="f-more" onClick={() => setMore(true)}>VER TODOS</button>}
        </Group>
      )}
      {facets.sizes.length > 0 && (
        <Group title="Tamanho">
          {facets.sizes.map(([v, n]) => (
            <label className="f-opt" key={v}>
              <input type="checkbox" checked={current.sizes.includes(v)} onChange={e => toggle('tam', v, e.target.checked)} />
              <span>{v} ({n})</span>
            </label>
          ))}
        </Group>
      )}
      <Group title="Preço">
        <form className="f-price" onSubmit={e => {
          e.preventDefault();
          update(p => {
            const clean = (s: string) => { const d = s.replace(/[^\d,.]/g, ''); return (d.includes(',') ? d.replace(/\./g, '').replace(',', '.') : d).replace(/^\.+|\.+$/g, ''); };
            let lo = clean(min), hi = clean(max);
            if (lo && hi && Number(lo) > Number(hi)) [lo, hi] = [hi, lo]; // typed the other way round
            if (lo) p.set('min', lo); else p.delete('min');
            if (hi) p.set('max', hi); else p.delete('max');
          });
        }}>
          <input inputMode="decimal" placeholder="Mín" aria-label="Preço mínimo" value={min} onChange={e => setMin(e.target.value)} />
          <span>-</span>
          <input inputMode="decimal" placeholder="Máx" aria-label="Preço máximo" value={max} onChange={e => setMax(e.target.value)} />
          <button>OK</button>
        </form>
      </Group>
    </>
  );
}

export function ActiveChips({ current }: { current: FilterProps['current'] }) {
  const { update } = useListing();
  const chips: [string, string, string][] = [
    ...current.colors.map(v => ['cor', v, v] as [string, string, string]),
    ...current.sizes.map(v => ['tam', v, v] as [string, string, string]),
    ...(current.min ? [['min', current.min, `Mín R$${current.min}`] as [string, string, string]] : []),
    ...(current.max ? [['max', current.max, `Máx R$${current.max}`] as [string, string, string]] : []),
  ];
  if (!chips.length) return null;
  return (
    <motion.div className="chips" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }}>
      {chips.map(([k, v, label]) => (
        <button key={k + v} type="button" onClick={() => update(p => { const rest = p.getAll(k).filter(x => x !== v); p.delete(k); rest.forEach(x => p.append(k, x)); })}>{label} ×</button>
      ))}
      <button type="button" onClick={() => update(p => { ['cor', 'tam', 'min', 'max'].forEach(k => p.delete(k)); })}>Limpar filtros</button>
    </motion.div>
  );
}

export function MobileControls({ sort, total, noFilters, ...f }: FilterProps & { sort: string; total: number; noFilters?: boolean }) {
  const [open, setOpen] = useState(false);
  useLockScroll(open);
  useEscape(open, () => setOpen(false));
  const n = f.current.colors.length + f.current.sizes.length + (f.current.min || f.current.max ? 1 : 0);
  return (
    <>
      <div className={'m-ctrl' + (noFilters ? ' no-filters' : '')}>
        {!noFilters && <button type="button" onClick={() => setOpen(true)}>Filtrar{n ? ` (${n})` : ''} <FilterIc /></button>}
        <SortSelect value={sort} />
      </div>
      <AnimatePresence>
        {open && (
          <motion.aside className="drawer-filters" role="dialog" aria-modal="true" aria-label="Filtros"
            initial={{ x: '-100%' }} animate={{ x: 0 }} exit={{ x: '-100%' }} transition={{ type: 'tween', duration: 0.3, ease: [0.32, 0.72, 0, 1] }}>
            <div className="df-head">
              <button onClick={() => setOpen(false)} aria-label="Fechar filtros"><svg width="16" height="16" viewBox="0 0 24 24" stroke="var(--color-bg)" strokeWidth="2.4" aria-hidden><path d="M4 4l16 16M20 4L4 20" /></svg></button>
              <span>Filtros</span>
            </div>
            <div className="df-body"><FilterPanel {...f} /></div>
            <div className="df-foot"><button className="btn-pill" onClick={() => setOpen(false)}>Ver {total} {total === 1 ? 'produto' : 'produtos'}</button></div>
          </motion.aside>
        )}
      </AnimatePresence>
    </>
  );
}
