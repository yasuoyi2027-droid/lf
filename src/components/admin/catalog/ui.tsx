'use client';
// Small building blocks shared by the Coleções and Produtos screens.
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ChevronDown, ImageOff, Search } from 'lucide-react';
import { cx } from '../ui/basic';

/* ---------------- popover ---------------- */

/** Click-outside + Escape aware floating panel anchored below its trigger. */
export function Popover({ open, onClose, children, align = 'left', className, width = 'w-72' }: {
  open: boolean; onClose: () => void; children: React.ReactNode; align?: 'left' | 'right'; className?: string; width?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (ref.current && !ref.current.parentElement?.contains(e.target as Node)) onClose(); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onDown, true); document.removeEventListener('keydown', onKey); };
  }, [open, onClose]);
  // Keep the panel on screen: open upwards when there is no room below (the phone's bottom bar
  // covers ~5rem), otherwise scroll the page just enough to show it whole.
  const [up, setUp] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current, anchor = el?.parentElement;
    if (!open || !el || !anchor) return;
    const bottomLimit = window.innerHeight - (window.innerWidth < 1024 ? 88 : 12);
    const h = el.offsetHeight, a = anchor.getBoundingClientRect();
    const fitsBelow = a.bottom + h + 8 <= bottomLimit, fitsAbove = a.top - h - 8 >= 64;
    setUp(!fitsBelow && fitsAbove); // measured after layout
    if (!fitsBelow && !fitsAbove) window.scrollBy({ top: a.bottom + h + 8 - bottomLimit, behavior: 'smooth' });
  }, [open]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div ref={ref} initial={{ opacity: 0, y: -4, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -4, scale: 0.98, transition: { duration: 0.1 } }}
          transition={{ type: 'spring', stiffness: 500, damping: 34 }}
          className={cx('absolute z-40 max-w-[calc(100vw-2rem)]', up ? 'bottom-full mb-1.5' : 'top-full mt-1.5', 'rounded-xl border border-gray-200 bg-white p-1.5 shadow-xl shadow-gray-900/10', align === 'right' ? cx('right-0', up ? 'origin-bottom-right' : 'origin-top-right') : cx('left-0', up ? 'origin-bottom-left' : 'origin-top-left'), width, className)}>
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ---------------- select (custom listbox) ---------------- */

export type SelectOption<V extends string | number | null> = { value: V; label: string; description?: string; depth?: number; image?: string | null; icon?: React.ReactNode };

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function Select<V extends string | number | null>({ value, options, onChange, placeholder = 'Escolher…', searchable, label, className, width, align, size = 'md', disabled, icon }: {
  value: V; options: SelectOption<V>[]; onChange: (v: V) => void; placeholder?: string; searchable?: boolean; label?: string; className?: string;
  width?: string; align?: 'left' | 'right'; size?: 'sm' | 'md'; disabled?: boolean; icon?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [hi, setHi] = useState(0);
  const listId = useId();
  const current = options.find(o => o.value === value);
  const list = useMemo(() => (q ? options.filter(o => norm(o.label).includes(norm(q))) : options), [options, q]);
  const close = () => { setOpen(false); setQ(''); };
  const pick = (o: SelectOption<V>) => { onChange(o.value); close(); };
  const openList = () => { setHi(Math.max(0, options.findIndex(o => o.value === value))); setOpen(true); };
  const onKey = (e: React.KeyboardEvent) => {
    if (!open && (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openList(); return; }
    if (!open) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setHi(h => Math.min(list.length - 1, h + 1)); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setHi(h => Math.max(0, h - 1)); }
    if (e.key === 'Enter') { e.preventDefault(); if (list[hi]) pick(list[hi]); }
    if (e.key === 'Tab') close();
  };
  return (
    <div className={cx('relative', className)} onKeyDown={onKey}>
      <button type="button" disabled={disabled} aria-haspopup="listbox" aria-expanded={open} aria-controls={listId} aria-label={label}
        onClick={() => (open ? close() : openList())}
        className={cx('flex w-full items-center gap-2 rounded-lg border border-gray-200 bg-white text-left text-gray-900 shadow-sm transition hover:border-gray-300 focus-visible:border-[#7a2e3f] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7a2e3f]/20 disabled:opacity-60',
          size === 'sm' ? 'h-9 px-2.5 text-[13px]' : 'h-10 px-3 text-sm', open && 'border-[#7a2e3f] ring-2 ring-[#7a2e3f]/20')}>
        {icon}
        {current?.image !== undefined && <MiniThumb src={current.image ?? null} />}
        <span className={cx('min-w-0 flex-1 truncate', !current && 'text-gray-400')}>{current?.label ?? placeholder}</span>
        <ChevronDown className={cx('h-4 w-4 shrink-0 text-gray-400 transition', open && 'rotate-180')} />
      </button>
      <Popover open={open} onClose={close} width={width ?? 'w-full min-w-56'} align={align}>
        {searchable && (
          <div className="relative mb-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
            <input autoFocus value={q} onChange={e => { setQ(e.target.value); setHi(0); }} placeholder="Buscar…" aria-label="Buscar opção"
              className="h-9 w-full rounded-lg bg-gray-50 pl-8 pr-2 text-sm outline-none placeholder:text-gray-400 focus:bg-gray-100" />
          </div>
        )}
        <ul id={listId} role="listbox" className="max-h-72 overflow-y-auto overscroll-contain">
          {list.map((o, i) => {
            const on = o.value === value;
            return (
              <li key={String(o.value)} role="option" aria-selected={on}>
                <button type="button" onClick={() => pick(o)} onMouseEnter={() => setHi(i)}
                  className={cx('flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition', hi === i ? 'bg-gray-100' : '', on ? 'font-medium text-gray-900' : 'text-gray-700')}
                  style={o.depth ? { paddingLeft: 10 + o.depth * 16 } : undefined}>
                  {o.icon}
                  {o.image !== undefined && <MiniThumb src={o.image ?? null} />}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{o.label}</span>
                    {o.description && <span className="block truncate text-xs font-normal text-gray-500">{o.description}</span>}
                  </span>
                  {on && <Check className="h-4 w-4 shrink-0 text-[#7a2e3f]" />}
                </button>
              </li>
            );
          })}
          {list.length === 0 && <li className="px-3 py-6 text-center text-sm text-gray-500">Nada encontrado.</li>}
        </ul>
      </Popover>
    </div>
  );
}

/* ---------------- segmented control ---------------- */

export function Segmented<V extends string>({ value, options, onChange, size = 'md', label }: {
  value: V; options: { value: V; label: React.ReactNode; title?: string }[]; onChange: (v: V) => void; size?: 'sm' | 'md'; label?: string;
}) {
  const id = useId();
  return (
    <div role="radiogroup" aria-label={label} className={cx('inline-flex rounded-lg bg-gray-100 p-0.5', size === 'sm' ? 'text-xs' : 'text-sm')}>
      {options.map(o => {
        const on = o.value === value;
        return (
          <button key={o.value} type="button" role="radio" aria-checked={on} title={o.title} onClick={() => onChange(o.value)}
            className={cx('relative flex items-center gap-1.5 rounded-md font-medium transition', size === 'sm' ? 'h-7 px-2.5' : 'h-8 px-3', on ? 'text-gray-900' : 'text-gray-500 hover:text-gray-800')}>
            {on && <motion.span layoutId={`seg-${id}`} className="absolute inset-0 rounded-md bg-white shadow-sm ring-1 ring-gray-200/70" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
            <span className="relative flex items-center gap-1.5">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ---------------- thumbs & badges ---------------- */

export function MiniThumb({ src, className }: { src: string | null; className?: string }) {
  return (
    <span className={cx('relative grid h-7 w-7 shrink-0 place-items-center overflow-hidden rounded-md bg-gray-100 ring-1 ring-gray-200/70', className)}>
      {src ? <Image src={src} alt="" fill sizes="28px" className="object-cover" /> : <ImageOff className="h-3 w-3 text-gray-300" />}
    </span>
  );
}

export function Thumb({ src, className = 'h-12 w-10', sizes = '48px', alt = '' }: { src: string | null; className?: string; sizes?: string; alt?: string }) {
  return (
    <span className={cx('relative grid shrink-0 place-items-center overflow-hidden rounded-lg bg-gray-100 ring-1 ring-gray-200/70', className)}>
      {src ? <Image src={src} alt={alt} fill sizes={sizes} className="object-cover" /> : <ImageOff className="h-4 w-4 text-gray-300" />}
    </span>
  );
}

export function StockBadge({ stock, untracked, compact }: { stock: number; untracked?: boolean; compact?: boolean }) {
  if (untracked && stock <= 0) return <Pill tone="blue">{compact ? 'Sob encomenda' : 'Vende sem estoque'}</Pill>;
  if (stock <= 0) return <Pill tone="red">Esgotado</Pill>;
  if (stock <= 2) return <Pill tone="orange">{compact ? `${stock} un.` : `Últimas ${stock} un.`}</Pill>;
  return <Pill tone="green">{stock} em estoque</Pill>;
}

const PILL = {
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-600/15',
  red: 'bg-red-50 text-red-700 ring-red-600/15',
  orange: 'bg-orange-50 text-orange-700 ring-orange-600/15',
  gray: 'bg-gray-100 text-gray-600 ring-gray-500/15',
  blue: 'bg-sky-50 text-sky-700 ring-sky-600/15',
  teal: 'bg-[#dcaeb5]/25 text-[#5a1f2d] ring-[#7a2e3f]/20',
} as const;
export type PillTone = keyof typeof PILL;

export function Pill({ tone = 'gray', children, dot, className }: { tone?: PillTone; children: React.ReactNode; dot?: boolean; className?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset', PILL[tone], className)}>
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

export const STATUS_PILL: Record<string, { label: string; tone: PillTone }> = {
  active: { label: 'À venda', tone: 'green' },
  draft: { label: 'Escondido', tone: 'gray' },
  archived: { label: 'Arquivado', tone: 'orange' },
};
export function StatusPill({ status }: { status: string }) {
  const s = STATUS_PILL[status] ?? { label: status, tone: 'gray' as const };
  return <Pill tone={s.tone} dot>{s.label}</Pill>;
}

export function Skeleton({ className }: { className?: string }) {
  return <span className={cx('block animate-pulse rounded-lg bg-gray-200/70', className)} />;
}

/** Character counter that turns orange when over the recommended size. */
export function Counter({ n, max }: { n: number; max: number }) {
  return <span className={cx('tabular-nums', n > max ? 'text-orange-600' : 'text-gray-400')}>{n}/{max}</span>;
}
