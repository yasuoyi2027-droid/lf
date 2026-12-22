'use client';
// Calendar, single date picker and date-range picker (presets + two months + comparison). No native date inputs.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { cx } from './basic';
import { Popover } from './popover';
import { Select } from './select';

/* ---------------- date helpers ('YYYY-MM-DD', Brazil time) ---------------- */

const TZ = 'America/Sao_Paulo';
export const todayYmd = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());
export const addDaysYmd = (s: string, n: number) => { const d = new Date(s + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const addMonthsYmd = (s: string, n: number) => { const d = new Date(s.slice(0, 7) + '-01T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 10); };
const isYmd = (s: string | null | undefined): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);
const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const MONTHS_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const WEEK = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

/** "2026-12-17" -> "17 dez 2026" (year omitted when it is the current one and `short`). */
export function fmtYmd(s: string | null | undefined, opts: { year?: boolean } = {}): string {
  if (!isYmd(s)) return '';
  const [y, m, d] = s.split('-').map(Number);
  const showYear = opts.year ?? y !== Number(todayYmd().slice(0, 4));
  return `${d} ${MONTHS_SHORT[m - 1]}${showYear ? ` ${y}` : ''}`;
}
export function fmtRangeYmd(from: string, to: string): string {
  if (from === to) return fmtYmd(from);
  const sameYear = from.slice(0, 4) === to.slice(0, 4);
  return `${fmtYmd(from, { year: sameYear ? false : undefined })} – ${fmtYmd(to)}`;
}
const toBr = (s: string) => (isYmd(s) ? s.split('-').reverse().join('/') : '');
const fromBr = (s: string) => { const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); if (!m) return null; const v = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; return isNaN(new Date(v + 'T12:00:00Z').getTime()) ? null : v; };

function monthGrid(first: string) {
  const d = new Date(first.slice(0, 7) + '-01T12:00:00Z');
  const start = addDaysYmd(d.toISOString().slice(0, 10), -d.getUTCDay());
  return Array.from({ length: 42 }, (_, i) => addDaysYmd(start, i));
}

/* ---------------- calendar ---------------- */

export function Calendar({ month, onMonth, months = 1, selected, from, to, onPick, min, max, hover, onHover }: {
  month: string; onMonth: (m: string) => void; months?: 1 | 2;
  selected?: string | null; from?: string | null; to?: string | null; onPick: (d: string) => void; min?: string; max?: string;
  hover?: string | null; onHover?: (d: string | null) => void;
}) {
  const today = todayYmd();
  const rangeEnd = to ?? (from && hover ? hover : null);
  const [a, b] = from && rangeEnd ? (from <= rangeEnd ? [from, rangeEnd] : [rangeEnd, from]) : [from ?? null, null];
  return (
    <div className="flex flex-col gap-6 sm:flex-row" onMouseLeave={() => onHover?.(null)}>
      {Array.from({ length: months }, (_, mi) => {
        const first = addMonthsYmd(month, mi);
        const ym = first.slice(0, 7);
        const [y, m] = ym.split('-').map(Number);
        const days = monthGrid(first);
        const rows = days.slice(35).every(x => x.slice(0, 7) !== ym) ? days.slice(0, 35) : days;
        return (
          <div key={ym} className="w-full sm:w-[252px]">
            <div className="mb-2 flex h-8 items-center justify-between">
              <button type="button" onClick={() => onMonth(addMonthsYmd(month, -1))} className={cx('grid h-8 w-8 place-items-center rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-900', mi > 0 && 'invisible')} aria-label="Mês anterior"><ChevronLeft className="h-4 w-4" /></button>
              <p className="text-[13px] font-semibold capitalize text-gray-900">{MONTHS[m - 1]} {y}</p>
              <button type="button" onClick={() => onMonth(addMonthsYmd(month, 1))} className={cx('grid h-8 w-8 place-items-center rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-900', mi < months - 1 && 'invisible')} aria-label="Próximo mês"><ChevronRight className="h-4 w-4" /></button>
            </div>
            <div className="grid grid-cols-7 text-center text-[11px] font-medium text-gray-400">{WEEK.map((w, i) => <span key={i} className="py-1">{w}</span>)}</div>
            <div className="grid grid-cols-7" role="grid">
              {rows.map(d => {
                const out = d.slice(0, 7) !== ym;
                const disabled = (min && d < min) || (max && d > max);
                const isSel = selected === d || d === a || d === b;
                const inRange = a && b && d > a && d < b;
                const edgeL = a && b && d === a && a !== b;
                const edgeR = a && b && d === b && a !== b;
                if (out) return <span key={d} className="h-9" />;
                return (
                  <div key={d} className={cx('relative h-9', (inRange || edgeL || edgeR) && 'bg-[#dcaeb5]/30', edgeL && 'rounded-l-full', edgeR && 'rounded-r-full')}>
                    <button type="button" disabled={!!disabled} onClick={() => onPick(d)} onMouseEnter={() => onHover?.(d)}
                      aria-pressed={isSel} aria-label={fmtYmd(d, { year: true })}
                      className={cx('relative mx-auto grid h-9 w-9 place-items-center rounded-full text-[13px] tabular-nums transition-colors disabled:pointer-events-none disabled:text-gray-300',
                        isSel ? 'bg-[#7a2e3f] font-semibold text-white shadow-sm' : inRange ? 'text-[#3b1420] hover:bg-white/70' : 'text-gray-800 hover:bg-gray-100',
                        d === today && !isSel && 'font-semibold text-[#66253a] after:absolute after:bottom-1 after:h-1 after:w-1 after:rounded-full after:bg-[#7a2e3f]')}>
                      {Number(d.slice(8))}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ---------------- single date picker ---------------- */

export function DatePicker({ value, onChange, placeholder = 'Escolher data', id, min, max, clearable = true, className, 'aria-label': ariaLabel }: {
  value: string | null; onChange: (v: string | null) => void; placeholder?: string; id?: string; min?: string; max?: string; clearable?: boolean; className?: string; 'aria-label'?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLButtonElement>(null);
  const [month, setMonth] = useState(value ?? todayYmd());
  useEffect(() => { if (open) setMonth(value ?? todayYmd()); }, [open, value]);
  const close = useCallback(() => setOpen(false), []);
  return (
    <div className={cx('relative', className)}>
      <button ref={ref} id={id} type="button" onClick={() => setOpen(o => !o)} aria-label={ariaLabel} aria-expanded={open}
        className={cx('flex h-10 w-full items-center gap-2 rounded-lg border bg-white px-3 text-left text-sm shadow-sm outline-none transition focus-visible:ring-2 focus-visible:ring-[#7a2e3f]/20',
          open ? 'border-[#7a2e3f] ring-2 ring-[#7a2e3f]/20' : 'border-gray-200 hover:border-gray-300')}>
        <CalendarDays className="h-4 w-4 shrink-0 text-gray-400" />
        <span className={cx('flex-1 truncate', value ? 'text-gray-900' : 'text-gray-400')}>{value ? fmtYmd(value, { year: true }) : placeholder}</span>
      </button>
      {clearable && value && (
        <button type="button" onClick={() => onChange(null)} className="absolute right-2 top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-md text-gray-400 hover:bg-gray-100 hover:text-gray-700" aria-label="Limpar data"><X className="h-3.5 w-3.5" /></button>
      )}
      <Popover open={open} onClose={close} anchorRef={ref} className="p-3" sheetOnMobile>
        <div className="px-1 pb-2 sm:px-0 sm:pb-0">
          <Calendar month={month} onMonth={setMonth} selected={value} min={min} max={max} onPick={d => { onChange(d); close(); }} />
          <div className="mt-2 flex items-center justify-between border-t border-gray-100 pt-2">
            <button type="button" onClick={() => { onChange(todayYmd()); close(); }} className="rounded-md px-2 py-1 text-xs font-medium text-[#66253a] hover:bg-[#dcaeb5]/20">Hoje</button>
            {clearable && value && <button type="button" onClick={() => { onChange(null); close(); }} className="rounded-md px-2 py-1 text-xs font-medium text-gray-500 hover:bg-gray-100">Limpar</button>}
          </div>
        </div>
      </Popover>
    </div>
  );
}

/* ---------------- date range picker ---------------- */

export type RangePreset = { key: string; label: string; range: () => [string, string] };
export type CompareMode = 'prev' | 'yoy' | 'none';

export function defaultPresets(): RangePreset[] {
  const t = () => todayYmd();
  return [
    { key: 'hoje', label: 'Hoje', range: () => [t(), t()] },
    { key: 'ontem', label: 'Ontem', range: () => [addDaysYmd(t(), -1), addDaysYmd(t(), -1)] },
    { key: '7', label: 'Últimos 7 dias', range: () => [addDaysYmd(t(), -6), t()] },
    { key: '30', label: 'Últimos 30 dias', range: () => [addDaysYmd(t(), -29), t()] },
    { key: '90', label: 'Últimos 90 dias', range: () => [addDaysYmd(t(), -89), t()] },
    { key: 'mes', label: 'Este mês', range: () => [t().slice(0, 8) + '01', t()] },
    { key: 'mes-passado', label: 'Mês passado', range: () => { const end = addDaysYmd(t().slice(0, 8) + '01', -1); return [end.slice(0, 8) + '01', end]; } },
    { key: 'ano', label: 'Este ano', range: () => [t().slice(0, 5) + '01-01', t()] },
  ];
}

/** Text field "dd/mm/aaaa" that commits on blur/Enter. */
function DayField({ label, value, onCommit }: { label: string; value: string | null; onCommit: (v: string) => void }) {
  const [text, setText] = useState(value ? toBr(value) : '');
  const [last, setLast] = useState(value);
  if (value !== last) { setLast(value); setText(value ? toBr(value) : ''); }
  const commit = () => { const v = fromBr(text.trim()); if (v) onCommit(v); else setText(value ? toBr(value) : ''); };
  return (
    <label className="flex min-w-0 flex-1 flex-col gap-1">
      <span className="text-[11px] font-medium text-gray-500">{label}</span>
      <input value={text} onChange={e => setText(e.target.value.replace(/[^\d/]/g, '').slice(0, 10))} onBlur={commit} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); commit(); } }}
        placeholder="dd/mm/aaaa" inputMode="numeric"
        className="h-9 w-full rounded-lg border border-gray-200 bg-white px-2.5 text-[13px] tabular-nums text-gray-900 shadow-sm outline-none focus:border-[#7a2e3f] focus:ring-2 focus:ring-[#7a2e3f]/20" />
    </label>
  );
}

export type RangeValue = { key: string; from: string; to: string };

export function DateRangePicker({ value, onApply, presets = defaultPresets(), compare, onCompare, max = todayYmd(), triggerClassName, triggerLabel, size = 'md' }: {
  value: RangeValue; onApply: (v: RangeValue, compare?: CompareMode) => void; presets?: RangePreset[];
  compare?: CompareMode; onCompare?: boolean; max?: string; triggerClassName?: string; triggerLabel?: React.ReactNode; size?: 'sm' | 'md';
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLButtonElement>(null);
  const [draft, setDraft] = useState<{ key: string; from: string | null; to: string | null }>(value);
  const [cmp, setCmp] = useState<CompareMode>(compare ?? 'prev');
  const [month, setMonth] = useState(addMonthsYmd(value.to, -1));
  const [hover, setHover] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    setDraft(value); setCmp(compare ?? 'prev'); setHover(null);
    setMonth(window.innerWidth < 640 ? value.to : addMonthsYmd(value.to, -1));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const close = useCallback(() => setOpen(false), []);
  const presetLabel = presets.find(p => p.key === value.key)?.label;

  const pick = (d: string) => {
    if (!draft.from || draft.to) setDraft({ key: 'custom', from: d, to: null });
    else { const [a, b] = d < draft.from ? [d, draft.from] : [draft.from, d]; setDraft({ key: 'custom', from: a, to: b }); }
  };
  const choosePreset = (p: RangePreset) => {
    const [from, to] = p.range();
    setDraft({ key: p.key, from, to });
    setMonth(window.innerWidth < 640 ? to : addMonthsYmd(to, -1));
  };
  const canApply = !!draft.from;
  const apply = () => {
    if (!draft.from) return;
    const to = draft.to ?? draft.from;
    const match = presets.find(p => { const [a, b] = p.range(); return a === draft.from && b === to; });
    onApply({ key: match?.key ?? 'custom', from: draft.from, to }, onCompare ? cmp : undefined);
    close();
  };
  const days = draft.from ? Math.round((new Date((draft.to ?? draft.from) + 'T12:00:00Z').getTime() - new Date(draft.from + 'T12:00:00Z').getTime()) / 864e5) + 1 : 0;

  return (
    <>
      <button ref={ref} type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} aria-haspopup="dialog"
        className={cx('inline-flex items-center gap-2 rounded-lg border bg-white font-medium text-gray-800 shadow-sm transition hover:bg-gray-50',
          open ? 'border-[#7a2e3f] ring-2 ring-[#7a2e3f]/20' : 'border-gray-200', size === 'sm' ? 'h-8 px-2.5 text-xs' : 'h-9 px-3 text-[13px]', triggerClassName)}>
        <CalendarDays className="h-4 w-4 text-gray-500" />
        <span className="truncate">{triggerLabel ?? (value.key !== 'custom' && presetLabel ? presetLabel : fmtRangeYmd(value.from, value.to))}</span>
        <ChevronDown className={cx('h-4 w-4 text-gray-400 transition-transform', open && 'rotate-180')} />
      </button>
      <Popover open={open} onClose={close} anchorRef={ref} align="end" sheetOnMobile title="Período" className="overflow-hidden p-0">
        <div className="flex flex-col sm:flex-row">
          <div className="flex gap-1.5 overflow-x-auto border-b border-gray-100 px-4 py-2 sm:w-44 sm:shrink-0 sm:flex-col sm:gap-0.5 sm:overflow-visible sm:border-b-0 sm:border-r sm:bg-gray-50/60 sm:p-2">
            {presets.map(p => (
              <button key={p.key} type="button" onClick={() => choosePreset(p)}
                className={cx('shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-left text-[13px] transition sm:rounded-lg sm:px-2.5',
                  draft.key === p.key ? 'bg-[#7a2e3f] font-medium text-white sm:bg-white sm:text-gray-900 sm:shadow-sm sm:ring-1 sm:ring-gray-200' : 'bg-gray-100 text-gray-700 hover:bg-gray-200 sm:bg-transparent sm:hover:bg-gray-100')}>
                {p.label}
              </button>
            ))}
            <button type="button" onClick={() => setDraft(d => ({ ...d, key: 'custom' }))}
              className={cx('shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-left text-[13px] transition sm:rounded-lg sm:px-2.5',
                draft.key === 'custom' ? 'bg-[#7a2e3f] font-medium text-white sm:bg-white sm:text-gray-900 sm:shadow-sm sm:ring-1 sm:ring-gray-200' : 'bg-gray-100 text-gray-700 hover:bg-gray-200 sm:bg-transparent sm:hover:bg-gray-100')}>
              Personalizado
            </button>
          </div>
          <div className="p-4">
            <div className="mb-4 flex items-end gap-2">
              <DayField label="Início" value={draft.from} onCommit={v => { setDraft(d => ({ key: 'custom', from: v, to: d.to && d.to >= v ? d.to : v })); setMonth(window.innerWidth < 640 ? v : v); }} />
              <span className="pb-2 text-gray-300">→</span>
              <DayField label="Fim" value={draft.to ?? draft.from} onCommit={v => setDraft(d => ({ key: 'custom', from: d.from && d.from <= v ? d.from : v, to: v }))} />
            </div>
            <div className="hidden sm:block"><Calendar months={2} month={month} onMonth={setMonth} from={draft.from} to={draft.to} hover={hover} onHover={setHover} onPick={pick} max={max} /></div>
            <div className="sm:hidden"><Calendar months={1} month={month} onMonth={setMonth} from={draft.from} to={draft.to} onPick={pick} max={max} /></div>
          </div>
        </div>
        <div className="flex flex-col gap-3 border-t border-gray-100 bg-gray-50/60 px-4 py-3 sm:flex-row sm:items-center">
          {onCompare ? (
            <div className="flex items-center gap-2">
              <span className="shrink-0 text-xs font-medium text-gray-500">Comparar com</span>
              <Select size="sm" className="w-52" value={cmp} onChange={v => setCmp(v as CompareMode)} options={[
                { value: 'prev', label: 'Período anterior' }, { value: 'yoy', label: 'Mesmo período do ano passado' }, { value: 'none', label: 'Sem comparação' },
              ]} aria-label="Comparar com" />
            </div>
          ) : <span className="text-xs text-gray-500">{days ? `${days} ${days === 1 ? 'dia' : 'dias'}` : 'Escolha o início'}</span>}
          <div className="flex gap-2 sm:ml-auto">
            <button type="button" onClick={close} className="h-9 flex-1 rounded-lg border border-gray-200 bg-white px-4 text-[13px] font-medium text-gray-700 shadow-sm hover:bg-gray-50 sm:flex-none">Cancelar</button>
            <button type="button" onClick={apply} disabled={!canApply} className="h-9 flex-1 rounded-lg bg-[#1a1a1a] px-4 text-[13px] font-medium text-white shadow-sm hover:bg-black disabled:opacity-40 sm:flex-none">Aplicar</button>
          </div>
        </div>
      </Popover>
    </>
  );
}

/** Helper for screens: is this range one of the presets? */
export function usePresetKey(from: string, to: string, presets = defaultPresets()) {
  return useMemo(() => presets.find(p => { const [a, b] = p.range(); return a === from && b === to; })?.key ?? 'custom', [from, to, presets]);
}
