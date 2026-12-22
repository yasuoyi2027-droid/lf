'use client';
import { useCallback, useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ChevronDown, ChevronLeft, ChevronRight, Copy, LoaderCircle, Search, X } from 'lucide-react';
import type { ActionResult } from '@/lib/admin/types';
import { btn, cx, inputCls } from './basic';
import { useToast } from './feedback';
import { Popover } from './popover';
import { Select } from './select';
import { DateRangePicker, defaultPresets, fmtRangeYmd, todayYmd } from './date-picker';

/** Runs a server action inside a transition and shows a toast with the result. */
export function useRunAction() {
  const toast = useToast();
  const [pending, start] = useTransition();
  function run<T>(fn: () => Promise<ActionResult<T>>, opts: { success?: string | false; onSuccess?: (data: T | undefined) => void; onError?: (e: string) => void } = {}) {
    start(async () => {
      try {
        const r = await fn();
        if (!r) return; // redirected
        if (r.ok) {
          // a message chosen by the screen (it knows the context: bulk, undo…) wins over the action's generic one
          const msg = opts.success === false ? null : (opts.success ?? r.message ?? 'Salvo!');
          if (msg) toast.success(msg);
          opts.onSuccess?.(r.data);
        } else {
          toast.error(r.error);
          opts.onError?.(r.error);
        }
      } catch (e) {
        // redirect() from the server is handled by Next; anything else is a network/server error
        if (e && typeof e === 'object' && 'digest' in e && String((e as { digest: unknown }).digest).startsWith('NEXT_REDIRECT')) throw e;
        toast.error('Não foi possível concluir. Verifique a conexão e tente de novo.');
      }
    });
  }
  return { run, pending };
}

export function Spinner({ className }: { className?: string }) {
  return <LoaderCircle className={cx('h-4 w-4 animate-spin', className)} />;
}

export function Button({ loading, variant = 'secondary', size = 'md', className, children, disabled, ...rest }:
  React.ButtonHTMLAttributes<HTMLButtonElement> & { loading?: boolean; variant?: Parameters<typeof btn>[0]; size?: Parameters<typeof btn>[1] }) {
  return (
    <button type="button" {...rest} disabled={disabled || loading} className={cx(btn(variant, size), className)}>
      {loading && <Spinner />}
      {children}
    </button>
  );
}

/** Updates the URL search params (resets page). */
export function useQueryParams() {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [pending, start] = useTransition();
  const set = (patch: Record<string, string | null | undefined>) => {
    const next = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v == null || v === '') next.delete(k);
      else next.set(k, v);
    }
    if (!('page' in patch)) next.delete('page');
    const qs = next.toString();
    start(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  };
  return { sp, set, pending };
}

export function SearchInput({ placeholder = 'Buscar…', param = 'q', className }: { placeholder?: string; param?: string; className?: string }) {
  const { sp, set, pending } = useQueryParams();
  const [value, setValue] = useState(sp.get(param) ?? '');
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => set({ [param]: value.trim() || null }), 350);
    return () => clearTimeout(timer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <div className={cx('relative min-w-0 flex-1', className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
      <input value={value} onChange={e => setValue(e.target.value)} placeholder={placeholder} className={inputCls + ' pl-9 pr-9'} type="search" aria-label={placeholder} />
      {pending ? <Spinner className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400" /> : value && (
        <button onClick={() => setValue('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700" aria-label="Limpar"><X className="h-4 w-4" /></button>
      )}
    </div>
  );
}

export function FilterSelect({ param, options, placeholder, className }: { param: string; options: { value: string; label: string }[]; placeholder: string; className?: string }) {
  const { sp, set } = useQueryParams();
  return (
    <Select value={sp.get(param) ?? ''} onChange={v => set({ [param]: v || null })} options={options} placeholder={placeholder} clearable
      searchable={options.length > 8} className={cx('w-auto min-w-36 max-w-full', className)} aria-label={placeholder} />
  );
}

/** Date range filter bound to two search params (presets + calendar). */
export function DateFilter({ fromParam = 'de', toParam = 'ate' }: { fromParam?: string; toParam?: string }) {
  const { sp, set } = useQueryParams();
  const from = sp.get(fromParam), to = sp.get(toParam);
  const t = todayYmd();
  return (
    <div className="flex items-center gap-1">
      <DateRangePicker
        value={{ key: from || to ? 'custom' : '30', from: from ?? to ?? t, to: to ?? from ?? t }}
        triggerLabel={from || to ? fmtRangeYmd(from ?? to!, to ?? from!) : 'Qualquer data'}
        onApply={v => set({ [fromParam]: v.from, [toParam]: v.to })}
        presets={defaultPresets()}
      />
      {(from || to) && <button type="button" onClick={() => set({ [fromParam]: null, [toParam]: null })} className="grid h-8 w-8 place-items-center rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700" aria-label="Limpar datas"><X className="h-4 w-4" /></button>}
    </div>
  );
}

/**
 * Shopify-style filter pill: "Pagamento ▾" -> popover with the filter UI; shows "Pagamento: Pago ×" when set.
 * `children` receives close() so the content can apply and close.
 */
export function FilterPill({ label, value, onClear, children, align = 'start' }: {
  label: string; value?: string | null; onClear?: () => void; children: (close: () => void) => React.ReactNode; align?: 'start' | 'end';
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
  const on = !!value;
  return (
    <span className={cx('inline-flex h-8 items-center rounded-full border text-[13px] transition', on ? 'border-gray-300 bg-gray-100 text-gray-900' : 'border-dashed border-gray-300 bg-white text-gray-600 hover:border-gray-400 hover:text-gray-900')}>
      <button ref={ref} type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} className="flex h-full items-center gap-1 pl-3 pr-2 font-medium">
        {label}{on && <span className="max-w-40 truncate font-normal text-gray-600">: {value}</span>}
        {!on && <ChevronDown className="h-3.5 w-3.5 opacity-60" />}
      </button>
      {on && onClear && (
        <button type="button" onClick={onClear} className="mr-1 grid h-6 w-6 place-items-center rounded-full text-gray-500 hover:bg-gray-200 hover:text-gray-900" aria-label={`Limpar ${label}`}><X className="h-3.5 w-3.5" /></button>
      )}
      <Popover open={open} onClose={close} anchorRef={ref} align={align} sheetOnMobile title={label} className="min-w-56 p-3">
        <div className="px-4 pb-4 sm:p-0">{children(close)}</div>
      </Popover>
    </span>
  );
}

/** Option list for FilterPill bodies (single choice, applies immediately). */
export function FilterOptions({ value, options, onPick }: { value: string; options: { value: string; label: string }[]; onPick: (v: string) => void }) {
  return (
    <div className="space-y-0.5">
      {options.map(o => (
        <button key={o.value} type="button" onClick={() => onPick(o.value)}
          className={cx('flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-[13px] transition hover:bg-gray-100', o.value === value ? 'font-semibold text-gray-900' : 'text-gray-700')}>
          <span className={cx('grid h-4 w-4 place-items-center rounded-full border', o.value === value ? 'border-[#7a2e3f] bg-[#7a2e3f]' : 'border-gray-300')}>
            {o.value === value && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
          </span>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Saved-view tabs for index pages (pill style, like Shopify). Links keep the page URL clean. */
export function ViewTabs({ tabs, current }: { tabs: { value: string; label: string; href: string; count?: number }[]; current: string }) {
  return (
    <div className="-mx-1 flex gap-1 overflow-x-auto px-1 py-1 [scrollbar-width:none]">
      {tabs.map(t => {
        const on = t.value === current;
        return (
          <Link key={t.value} href={t.href} scroll={false}
            className={cx('relative flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 text-[13px] font-medium transition', on ? 'text-gray-900' : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900')}>
            {on && <motion.span layoutId="view-tab" transition={{ type: 'spring', stiffness: 500, damping: 40 }} className="absolute inset-0 rounded-lg bg-gray-100 ring-1 ring-gray-200/80" />}
            <span className="relative">{t.label}</span>
            {t.count != null && <span className={cx('relative rounded-full px-1.5 text-[11px] tabular-nums', on ? 'bg-white text-gray-700 shadow-sm' : 'bg-gray-100 text-gray-500')}>{t.count.toLocaleString('pt-BR')}</span>}
          </Link>
        );
      })}
    </div>
  );
}

/** Floating bulk-actions bar shown when rows are selected. */
export function BulkBar({ count, onClear, children }: { count: number; onClear: () => void; children: React.ReactNode }) {
  return (
    <AnimatePresence>
      {count > 0 && (
        <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 24 }} transition={{ type: 'spring', stiffness: 420, damping: 34 }}
          className="fixed inset-x-3 bottom-20 z-40 mx-auto flex max-w-xl items-center gap-2 rounded-2xl bg-[#1f1f1f] p-2 pl-4 text-white shadow-2xl ring-1 ring-black/20 lg:bottom-6">
          <span className="text-[13px] font-medium tabular-nums">{count} selecionado{count > 1 ? 's' : ''}</span>
          <button type="button" onClick={onClear} className="rounded-md px-1.5 py-1 text-xs text-white/60 hover:bg-white/10 hover:text-white">Limpar</button>
          <div className="ml-auto flex items-center gap-1.5">{children}</div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
export const bulkBtn = 'inline-flex h-8 items-center gap-1.5 rounded-lg bg-white/10 px-3 text-[13px] font-medium text-white transition hover:bg-white/20 disabled:opacity-40';

export function CopyButton({ value, label = 'Copiar', className }: { value: string; label?: string; className?: string }) {
  const [done, setDone] = useState(false);
  const toast = useToast();
  return (
    <button type="button" className={cx('inline-flex h-7 items-center gap-1 rounded-md px-1.5 text-xs font-medium text-gray-500 transition hover:bg-gray-100 hover:text-gray-900', className)}
      onClick={async () => {
        try { await navigator.clipboard.writeText(value); setDone(true); toast.success('Copiado!'); setTimeout(() => setDone(false), 1500); }
        catch { toast.error('Não foi possível copiar.'); }
      }} aria-label={label} title={label}>
      {done ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
    </button>
  );
}

export function Pagination({ page, pageSize, total }: { page: number; pageSize: number; total: number }) {
  const pathname = usePathname();
  const sp = useSearchParams();
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const href = (p: number) => {
    const n = new URLSearchParams(sp.toString());
    if (p <= 1) n.delete('page'); else n.set('page', String(p));
    const qs = n.toString();
    return qs ? `${pathname}?${qs}` : pathname;
  };
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3 text-xs text-gray-500">
      <span>{from}–{to} de {total.toLocaleString('pt-BR')}</span>
      <div className="flex items-center gap-1">
        {page > 1 ? <Link href={href(page - 1)} className={btn('secondary', 'sm')} aria-label="Anterior"><ChevronLeft className="h-4 w-4" /></Link>
          : <span className={btn('secondary', 'sm') + ' opacity-40'}><ChevronLeft className="h-4 w-4" /></span>}
        <span className="px-2 tabular-nums">{page} / {pages}</span>
        {page < pages ? <Link href={href(page + 1)} className={btn('secondary', 'sm')} aria-label="Próxima"><ChevronRight className="h-4 w-4" /></Link>
          : <span className={btn('secondary', 'sm') + ' opacity-40'}><ChevronRight className="h-4 w-4" /></span>}
      </div>
    </div>
  );
}

/** Tabs driven by a search param (or by hrefs). Animated underline. */
export function Tabs({ tabs, param, current }: { tabs: { value: string; label: string; count?: number; href?: string }[]; param?: string; current: string }) {
  const { set } = useQueryParams();
  return (
    <div className="-mx-1 flex gap-1 overflow-x-auto border-b border-gray-200 px-1">
      {tabs.map(t => {
        const active = t.value === current;
        const inner = (
          <>
            {t.label}
            {t.count != null && <span className={cx('rounded-full px-1.5 py-px text-[11px] tabular-nums', active ? 'bg-[#7a2e3f] text-white' : 'bg-gray-100 text-gray-600')}>{t.count}</span>}
            {active && <motion.span layoutId={`tab-${param ?? 'href'}`} className="absolute inset-x-1 -bottom-px h-0.5 rounded-full bg-[#7a2e3f]" />}
          </>
        );
        const cls = cx('relative flex shrink-0 items-center gap-2 px-3 py-2.5 text-sm font-medium transition', active ? 'text-gray-900' : 'text-gray-500 hover:text-gray-800');
        return t.href
          ? <Link key={t.value} href={t.href} className={cls}>{inner}</Link>
          : <button key={t.value} type="button" onClick={() => set({ [param!]: t.value === tabs[0].value ? null : t.value })} className={cls}>{inner}</button>;
      })}
    </div>
  );
}

export function Switch({ checked, onChange, label, disabled, name, 'aria-label': ariaLabel }: { checked: boolean; onChange: (v: boolean) => void; label?: React.ReactNode; disabled?: boolean; name?: string; 'aria-label'?: string }) {
  return (
    <label className={cx('inline-flex cursor-pointer select-none items-center gap-2.5 text-sm text-gray-700', disabled && 'cursor-not-allowed opacity-60')}>
      <button type="button" role="switch" aria-checked={checked} aria-label={ariaLabel} disabled={disabled} onClick={() => onChange(!checked)}
        className={cx('relative h-5 w-9 shrink-0 rounded-full transition-colors', checked ? 'bg-[#7a2e3f]' : 'bg-gray-300')}>
        <motion.span layout transition={{ type: 'spring', stiffness: 600, damping: 35 }} className={cx('absolute top-0.5 h-4 w-4 rounded-full bg-white shadow', checked ? 'right-0.5' : 'left-0.5')} />
      </button>
      {name && <input type="hidden" name={name} value={checked ? 'on' : ''} />}
      {label}
    </label>
  );
}

export function Tooltip({ text, children, className }: { text: string; children: React.ReactNode; className?: string }) {
  return (
    <span className={cx('group/tt relative inline-flex', className)}>
      {children}
      <span role="tooltip" className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 hidden w-max max-w-[min(16rem,calc(100vw-2rem))] -translate-x-1/2 rounded-lg bg-gray-900 px-2.5 py-1.5 text-xs font-normal leading-snug text-white shadow-lg group-hover/tt:block group-focus-within/tt:block">
        {text}
      </span>
    </span>
  );
}

export function Checkbox({ checked, onChange, label, indeterminate, className }: { checked: boolean; onChange: (v: boolean) => void; label?: string; indeterminate?: boolean; className?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { if (ref.current) ref.current.indeterminate = !!indeterminate; }, [indeterminate]);
  const on = checked || indeterminate;
  return (
    <span className={cx('relative inline-grid h-[18px] w-[18px] shrink-0 place-items-center', className)}>
      <input ref={ref} type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} aria-label={label}
        className={cx('peer absolute inset-0 m-0 cursor-pointer appearance-none rounded-[5px] border shadow-sm transition',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#dcaeb5] focus-visible:ring-offset-1',
          on ? 'border-[#7a2e3f] bg-[#7a2e3f]' : 'border-gray-300 bg-white hover:border-gray-400')} />
      <svg viewBox="0 0 16 16" className={cx('pointer-events-none relative h-3 w-3 text-white transition', on ? 'scale-100 opacity-100' : 'scale-50 opacity-0')} fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {indeterminate && !checked ? <path d="M4 8h8" /> : <path d="m3.5 8.5 3 3 6-7" />}
      </svg>
    </span>
  );
}

/** Checkbox with a clickable text label. */
export function CheckboxLabel({ checked, onChange, children, hint }: { checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode; hint?: React.ReactNode }) {
  return (
    <label className="flex cursor-pointer select-none items-start gap-2.5 text-sm text-gray-700">
      <Checkbox checked={checked} onChange={onChange} className="mt-0.5" />
      <span>{children}{hint && <span className="block text-xs text-gray-500">{hint}</span>}</span>
    </label>
  );
}

/** Small "?" next to a label: explains it in plain words. Opens on hover (desktop) or tap (phone). */
export function InfoTip({ text, className, label = 'O que é isso?' }: { text: React.ReactNode; className?: string; label?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
  const hoverT = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  return (
    <>
      <button ref={ref} type="button" aria-label={label} aria-expanded={open}
        onClick={e => { e.preventDefault(); e.stopPropagation(); setOpen(o => !o); }}
        onMouseEnter={() => { clearTimeout(hoverT.current); hoverT.current = setTimeout(() => setOpen(true), 120); }}
        onMouseLeave={() => { clearTimeout(hoverT.current); hoverT.current = setTimeout(() => setOpen(false), 120); }}
        className={cx('inline-grid h-4 w-4 shrink-0 place-items-center rounded-full border border-gray-300 text-[10px] font-bold leading-none text-gray-400 transition hover:border-gray-500 hover:text-gray-700', className)}>
        ?
      </button>
      <Popover open={open} onClose={close} anchorRef={ref} align="center" className="pointer-events-none max-w-[260px] border-0 bg-gray-900 px-3 py-2 text-xs leading-relaxed text-white shadow-xl">
        {text}
      </Popover>
    </>
  );
}
