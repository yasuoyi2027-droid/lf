'use client';
// Styled replacements for native <select>, radios and number inputs.
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Check, ChevronDown, Minus, Plus, Search } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { cx } from './basic';
import { Popover } from './popover';

export type SelectOption = { value: string; label: string; description?: string; icon?: LucideIcon; disabled?: boolean };

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * Listbox select (keyboard: ↑ ↓ Enter Esc, type to search when `searchable`).
 * `value` '' shows the placeholder.
 */
export function Select({
  value, onChange, options, placeholder = 'Selecione…', searchable, size = 'md', className, id, disabled, 'aria-label': ariaLabel, align = 'start', clearable, renderValue,
}: {
  value: string; onChange: (v: string) => void; options: SelectOption[]; placeholder?: string; searchable?: boolean; size?: 'sm' | 'md';
  className?: string; id?: string; disabled?: boolean; 'aria-label'?: string; align?: 'start' | 'end'; clearable?: boolean; renderValue?: (o: SelectOption | undefined) => React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const btnRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const current = options.find(o => o.value === value);
  const shown = useMemo(() => {
    const t = norm(q.trim());
    const base = clearable && value ? [{ value: '', label: placeholder }, ...options] : options;
    return t ? base.filter(o => norm(o.label + ' ' + (o.description ?? '')).includes(t)) : base;
  }, [q, options, clearable, value, placeholder]);
  const close = useCallback(() => { setOpen(false); setQ(''); }, []);
  useEffect(() => {
    if (!open) return;
    const i = shown.findIndex(o => o.value === value);
    setActive(i >= 0 ? i : 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  useEffect(() => { listRef.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' }); }, [active]);

  const pickAt = (i: number) => { const o = shown[i]; if (!o || o.disabled) return; onChange(o.value); close(); btnRef.current?.focus(); };
  const onKey = (e: React.KeyboardEvent) => {
    if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setOpen(true); return; }
    if (!open) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(a => Math.min(shown.length - 1, a + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => Math.max(0, a - 1)); }
    else if (e.key === 'Enter') { e.preventDefault(); pickAt(active); }
    else if (e.key === 'Tab') close();
  };

  return (
    <>
      <button
        ref={btnRef} id={id} type="button" disabled={disabled} onClick={() => setOpen(o => !o)} onKeyDown={onKey}
        aria-haspopup="listbox" aria-expanded={open} aria-controls={listId} aria-label={ariaLabel}
        className={cx(
          'group inline-flex min-w-0 items-center gap-2 rounded-lg border bg-white text-left text-gray-900 shadow-sm outline-none transition',
          'focus-visible:border-[#7a2e3f] focus-visible:ring-2 focus-visible:ring-[#7a2e3f]/20 disabled:cursor-not-allowed disabled:bg-gray-50 disabled:text-gray-500',
          open ? 'border-[#7a2e3f] ring-2 ring-[#7a2e3f]/20' : 'border-gray-200 hover:border-gray-300',
          size === 'sm' ? 'h-8 px-2.5 text-[13px]' : 'h-10 px-3 text-sm',
          className ?? 'w-full',
        )}
      >
        {current?.icon && <current.icon className="h-4 w-4 shrink-0 text-gray-500" />}
        <span className={cx('min-w-0 flex-1 truncate', !current && 'text-gray-400')}>{renderValue ? renderValue(current) : current?.label ?? placeholder}</span>
        <ChevronDown className={cx('h-4 w-4 shrink-0 text-gray-400 transition-transform', open && 'rotate-180')} />
      </button>
      <Popover open={open} onClose={close} anchorRef={btnRef} align={align} matchWidth className="w-max max-w-sm overflow-hidden p-0">
        {searchable && (
          <div className="flex items-center gap-2 border-b border-gray-100 px-3">
            <Search className="h-4 w-4 text-gray-400" />
            <input autoFocus value={q} onChange={e => { setQ(e.target.value); setActive(0); }} onKeyDown={onKey} placeholder="Buscar…" className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-gray-400" aria-label="Buscar opção" />
          </div>
        )}
        <div ref={listRef} id={listId} role="listbox" tabIndex={-1} onKeyDown={onKey} className="max-h-72 overflow-y-auto p-1.5" aria-activedescendant={`${listId}-${active}`}>
          {shown.length === 0 && <p className="px-3 py-6 text-center text-sm text-gray-500">Nada encontrado.</p>}
          {shown.map((o, i) => {
            const sel = o.value === value;
            return (
              <button
                key={o.value + i} id={`${listId}-${i}`} data-i={i} type="button" role="option" aria-selected={sel} disabled={o.disabled}
                onMouseMove={() => setActive(i)} onClick={() => pickAt(i)}
                className={cx('flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] transition-colors disabled:opacity-40', i === active ? 'bg-gray-100' : '', sel ? 'font-semibold text-gray-900' : 'text-gray-700')}
              >
                {o.icon && <o.icon className="mt-px h-4 w-4 shrink-0 text-gray-500" />}
                <span className="min-w-0 flex-1">
                  <span className={cx('block truncate', !o.value && clearable && 'text-gray-500')}>{o.label}</span>
                  {o.description && <span className="block text-xs font-normal text-gray-500">{o.description}</span>}
                </span>
                <Check className={cx('mt-px h-4 w-4 shrink-0 text-[#66253a]', sel ? 'opacity-100' : 'opacity-0')} />
              </button>
            );
          })}
        </div>
      </Popover>
    </>
  );
}

/* ---------------- segmented control ---------------- */

export function Segmented<T extends string>({ value, onChange, options, size = 'md', className, layoutId }: {
  value: T; onChange: (v: T) => void; options: { value: T; label: React.ReactNode; icon?: LucideIcon }[]; size?: 'sm' | 'md'; className?: string; layoutId?: string;
}) {
  const auto = useId();
  return (
    <div role="radiogroup" className={cx('inline-flex rounded-lg bg-gray-100 p-0.5', className)}>
      {options.map(o => {
        const on = o.value === value;
        return (
          <button key={o.value} type="button" role="radio" aria-checked={on} onClick={() => onChange(o.value)}
            className={cx('relative flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md font-medium transition-colors', size === 'sm' ? 'h-7 px-2.5 text-xs' : 'h-8 px-3 text-[13px]', on ? 'text-gray-900' : 'text-gray-500 hover:text-gray-800')}>
            {on && <motion.span layoutId={layoutId ?? `seg-${auto}`} transition={{ type: 'spring', stiffness: 500, damping: 38 }} className="absolute inset-0 rounded-md bg-white shadow-sm ring-1 ring-black/5" />}
            {o.icon && <o.icon className="relative h-3.5 w-3.5" />}
            <span className="relative">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ---------------- radio cards / radio list ---------------- */

export function RadioCards<T extends string>({ value, onChange, options, columns = 3, className }: {
  value: T; onChange: (v: T) => void; options: { value: T; label: string; description?: string; icon?: LucideIcon }[]; columns?: 2 | 3 | 4; className?: string;
}) {
  return (
    <div role="radiogroup" className={cx('grid gap-2.5', columns === 2 ? 'sm:grid-cols-2' : columns === 3 ? 'sm:grid-cols-3' : 'grid-cols-2 sm:grid-cols-4', className)}>
      {options.map(o => {
        const on = o.value === value;
        return (
          <button key={o.value} type="button" role="radio" aria-checked={on} onClick={() => onChange(o.value)}
            className={cx('relative flex items-start gap-3 rounded-xl border p-3.5 text-left transition',
              on ? 'border-[#7a2e3f] bg-[#dcaeb5]/[.14] ring-1 ring-[#7a2e3f]' : 'border-gray-200 bg-white hover:border-gray-300 hover:bg-gray-50/60')}>
            {o.icon && (
              <span className={cx('grid h-9 w-9 shrink-0 place-items-center rounded-lg transition', on ? 'bg-[#7a2e3f] text-white' : 'bg-gray-100 text-gray-500')}>
                <o.icon className="h-[18px] w-[18px]" />
              </span>
            )}
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] font-semibold text-gray-900">{o.label}</span>
              {o.description && <span className="mt-0.5 block text-xs leading-snug text-gray-500">{o.description}</span>}
            </span>
            <RadioDot on={on} className="mt-0.5" />
          </button>
        );
      })}
    </div>
  );
}

export function RadioDot({ on, className }: { on: boolean; className?: string }) {
  return (
    <span className={cx('grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full border transition', on ? 'border-[#7a2e3f] bg-[#7a2e3f]' : 'border-gray-300 bg-white', className)} aria-hidden>
      <span className={cx('h-1.5 w-1.5 rounded-full bg-white transition', on ? 'scale-100' : 'scale-0')} />
    </span>
  );
}

export function RadioList<T extends string>({ value, onChange, options, name }: {
  value: T; onChange: (v: T) => void; options: { value: T; label: React.ReactNode; description?: React.ReactNode }[]; name?: string;
}) {
  return (
    <div role="radiogroup" aria-label={name} className="space-y-1">
      {options.map(o => (
        <button key={o.value} type="button" role="radio" aria-checked={o.value === value} onClick={() => onChange(o.value)}
          className="flex w-full items-start gap-2.5 rounded-lg px-1 py-1.5 text-left text-[13px] text-gray-800 hover:bg-gray-50">
          <RadioDot on={o.value === value} className="mt-px" />
          <span className="min-w-0 flex-1">{o.label}{o.description && <span className="block text-xs text-gray-500">{o.description}</span>}</span>
        </button>
      ))}
    </div>
  );
}

/* ---------------- number input with steppers ---------------- */

export function NumberInput({ value, onChange, min = 0, max = 1_000_000, step = 1, suffix, prefix, id, className, placeholder, allowEmpty, 'aria-label': ariaLabel }: {
  value: number | null; onChange: (v: number | null) => void; min?: number; max?: number; step?: number; suffix?: string; prefix?: string; id?: string;
  className?: string; placeholder?: string; allowEmpty?: boolean; 'aria-label'?: string;
}) {
  const [text, setText] = useState(value == null ? '' : String(value));
  const [last, setLast] = useState(value);
  if (value !== last) { setLast(value); setText(value == null ? '' : String(value)); }
  const clamp = (n: number) => Math.min(max, Math.max(min, n));
  const commit = (raw: string) => {
    const t = raw.replace(',', '.').replace(/[^\d.-]/g, '');
    if (!t) { if (allowEmpty) onChange(null); else { onChange(min); setText(String(min)); } return; }
    const n = clamp(Math.round(Number(t) / step) * step);
    if (Number.isFinite(n)) { onChange(n); setText(String(n)); }
  };
  const bump = (d: number) => { const n = clamp((value ?? 0) + d * step); onChange(n); setText(String(n)); };
  return (
    <div className={cx('flex h-10 items-stretch overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm transition focus-within:border-[#7a2e3f] focus-within:ring-2 focus-within:ring-[#7a2e3f]/20', className)}>
      {prefix && <span className="grid place-items-center pl-3 text-sm text-gray-400">{prefix}</span>}
      <input id={id} inputMode="numeric" value={text} placeholder={placeholder} aria-label={ariaLabel}
        onChange={e => { setText(e.target.value); const t = e.target.value.replace(/\D/g, ''); if (t) onChange(clamp(Number(t))); else if (allowEmpty) onChange(null); }}
        onBlur={e => commit(e.target.value)}
        onKeyDown={e => { if (e.key === 'ArrowUp') { e.preventDefault(); bump(1); } if (e.key === 'ArrowDown') { e.preventDefault(); bump(-1); } }}
        className="min-w-0 flex-1 bg-transparent px-3 text-sm tabular-nums text-gray-900 outline-none placeholder:text-gray-400" />
      {suffix && <span className="grid place-items-center pr-2 text-xs text-gray-400">{suffix}</span>}
      <div className="flex flex-col border-l border-gray-200">
        <button type="button" tabIndex={-1} onClick={() => bump(1)} className="grid flex-1 place-items-center px-2 text-gray-400 hover:bg-gray-50 hover:text-gray-700" aria-label="Aumentar"><Plus className="h-3 w-3" /></button>
        <button type="button" tabIndex={-1} onClick={() => bump(-1)} className="grid flex-1 place-items-center border-t border-gray-200 px-2 text-gray-400 hover:bg-gray-50 hover:text-gray-700" aria-label="Diminuir"><Minus className="h-3 w-3" /></button>
      </div>
    </div>
  );
}
