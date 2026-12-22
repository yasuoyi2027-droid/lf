'use client';
// Big, friendly controls for the theme editor (no raw browser widgets).
import { createContext, useContext, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Bold, Check, Italic, Link2, Unlink, X } from 'lucide-react';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');
export const ACCENT = '#66253a';

/* ---------------- layout bits ---------------- */

// lets the text inputs inside a FieldShell pick up its label without passing ids around
const FieldId = createContext<string | undefined>(undefined);

export function FieldShell({ label, help, children, htmlFor, aside }: { label: React.ReactNode; help?: React.ReactNode; children: React.ReactNode; htmlFor?: string; aside?: React.ReactNode }) {
  const auto = useId();
  const id = htmlFor ?? auto;
  return (
    <FieldId.Provider value={id}>
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-[14px] font-semibold text-gray-900">{label}</label>
        {aside}
      </div>
      {children}
      {help && <p className="text-[13px] leading-snug text-gray-500">{help}</p>}
    </div>
    </FieldId.Provider>
  );
}

export const inputCls = 'h-12 w-full rounded-xl border border-gray-200 bg-white px-3.5 text-[15px] text-gray-900 shadow-sm outline-none transition placeholder:text-gray-400 hover:border-gray-300 focus:border-[#7a2e3f] focus:ring-4 focus:ring-[#7a2e3f]/15';

export function TextInput({ value, onChange, placeholder, maxLength, id, autoFocus }: { value: string; onChange: (v: string) => void; placeholder?: string; maxLength?: number; id?: string; autoFocus?: boolean }) {
  const ctx = useContext(FieldId);
  return <input id={id ?? ctx} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} maxLength={maxLength} autoFocus={autoFocus} className={inputCls} />;
}

export function TextArea({ value, onChange, placeholder, maxLength, id, rows = 3 }: { value: string; onChange: (v: string) => void; placeholder?: string; maxLength?: number; id?: string; rows?: number }) {
  const ctx = useContext(FieldId);
  return <textarea id={id ?? ctx} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} maxLength={maxLength} rows={rows} className={inputCls + ' h-auto resize-none py-3 leading-relaxed'} />;
}

/** On/off row: the whole row is the button. */
export function Toggle({ checked, onChange, label, help }: { checked: boolean; onChange: (v: boolean) => void; label: React.ReactNode; help?: React.ReactNode }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}
      className="flex w-full items-center gap-3 rounded-xl border border-gray-200 bg-white p-3.5 text-left shadow-sm transition hover:border-gray-300 active:scale-[.99]">
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] font-semibold text-gray-900">{label}</span>
        {help && <span className="mt-0.5 block text-[13px] leading-snug text-gray-500">{help}</span>}
      </span>
      <span className={cx('relative h-7 w-12 shrink-0 rounded-full transition-colors', checked ? 'bg-[#7a2e3f]' : 'bg-gray-300')}>
        <motion.span layout transition={{ type: 'spring', stiffness: 600, damping: 34 }} className={cx('absolute top-1 h-5 w-5 rounded-full bg-white shadow', checked ? 'right-1' : 'left-1')} />
      </span>
      <span className="sr-only">{checked ? 'Ligado' : 'Desligado'}</span>
    </button>
  );
}

export function Segmented({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
  const id = useId();
  return (
    <div className="grid gap-1 rounded-xl bg-gray-100 p-1" style={{ gridTemplateColumns: `repeat(${options.length === 4 ? 2 : Math.min(options.length, 3)}, minmax(0, 1fr))` }} role="radiogroup">
      {options.map(o => {
        const on = o.value === value;
        return (
          <button key={o.value} type="button" role="radio" aria-checked={on} onClick={() => onChange(o.value)}
            className={cx('relative h-10 rounded-lg px-1 text-[13px] font-semibold transition-colors', on ? 'text-gray-900' : 'text-gray-500 hover:text-gray-800')}>
            {on && <motion.span layoutId={id} className="absolute inset-0 rounded-lg bg-white shadow-sm ring-1 ring-black/5" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
            <span className="relative">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function Slider({ value, onChange, min, max, step = 1, unit = '' }: { value: number; onChange: (v: number) => void; min: number; max: number; step?: number; unit?: string }) {
  const pct = ((value - min) / Math.max(1, max - min)) * 100;
  return (
    <div className="flex items-center gap-3">
      <div className="relative h-10 flex-1">
        <div className="absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 rounded-full bg-gray-200" />
        <div className="absolute left-0 top-1/2 h-2 -translate-y-1/2 rounded-full bg-[#7a2e3f]" style={{ width: `${pct}%` }} />
        <div className="pointer-events-none absolute top-1/2 h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#7a2e3f] bg-white shadow" style={{ left: `${pct}%` }} />
        <input type="range" min={min} max={max} step={step} value={value} onChange={e => onChange(Number(e.target.value))} aria-label="Valor"
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
      </div>
      <span className="w-14 rounded-lg bg-gray-100 py-2 text-center text-[14px] font-semibold tabular-nums text-gray-800">{value}{unit}</span>
    </div>
  );
}

/* ---------------- popover (portal, positioned under its anchor) ---------------- */

export function Popover({ anchor, open, onClose, children, width = 320 }: { anchor: React.RefObject<HTMLElement | null>; open: boolean; onClose: () => void; children: React.ReactNode; width?: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number; up: boolean } | null>(null);
  useLayoutEffect(() => {
    if (!open || !anchor.current) return;
    const place = () => {
      const r = anchor.current!.getBoundingClientRect();
      const left = Math.max(8, Math.min(r.left, innerWidth - width - 8));
      const up = r.bottom + 360 > innerHeight && r.top > 380;
      setPos({ top: up ? r.top - 8 : r.bottom + 8, left, up });
    };
    place();
    addEventListener('resize', place);
    addEventListener('scroll', place, true);
    return () => { removeEventListener('resize', place); removeEventListener('scroll', place, true); };
  }, [open, anchor, width]);
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node) && !anchor.current?.contains(e.target as Node)) onClose(); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('mousedown', down);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key); };
  }, [open, onClose, anchor]);
  if (typeof document === 'undefined') return null;
  return createPortal(
    <AnimatePresence>
      {open && pos && (
        <motion.div ref={box} initial={{ opacity: 0, y: pos.up ? 6 : -6, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: pos.up ? 6 : -6, scale: 0.98 }}
          transition={{ duration: 0.14 }} style={{ position: 'fixed', left: pos.left, width, ...(pos.up ? { bottom: innerHeight - pos.top } : { top: pos.top }) }}
          className="z-[200] overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl">
          {children}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

/* ---------------- modal ---------------- */

export function Modal({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; footer?: React.ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [open, onClose]);
  if (typeof document === 'undefined') return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[150] flex items-end justify-center sm:items-center sm:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-gray-900/45 backdrop-blur-[2px]" onClick={onClose} />
          <motion.div role="dialog" aria-modal="true" aria-label={title} initial={{ y: 30, opacity: 0, scale: 0.98 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: 20, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 420, damping: 36 }}
            className={cx('relative flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl', wide ? 'sm:max-w-3xl' : 'sm:max-w-lg')}>
            <div className="flex items-center gap-3 border-b border-gray-100 px-5 py-4">
              <h2 className="flex-1 text-[17px] font-bold text-gray-900">{title}</h2>
              <button onClick={onClose} className="grid h-10 w-10 place-items-center rounded-full text-gray-500 hover:bg-gray-100" aria-label="Fechar"><X className="h-5 w-5" /></button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-5">{children}</div>
            {footer && <div className="flex items-center justify-end gap-2 border-t border-gray-100 px-5 py-3.5">{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

export function Btn({ children, onClick, variant = 'secondary', className, disabled, type = 'button', title }: {
  children: React.ReactNode; onClick?: () => void; variant?: 'primary' | 'secondary' | 'ghost' | 'danger'; className?: string; disabled?: boolean; type?: 'button' | 'submit'; title?: string;
}) {
  const v = {
    primary: 'bg-[#66253a] text-white shadow-sm hover:bg-[#5a1f2d] disabled:bg-gray-300',
    secondary: 'border border-gray-200 bg-white text-gray-800 shadow-sm hover:bg-gray-50',
    ghost: 'text-gray-700 hover:bg-gray-100',
    danger: 'bg-red-600 text-white hover:bg-red-700',
  }[variant];
  return (
    <button type={type} onClick={onClick} disabled={disabled} title={title}
      className={cx('inline-flex h-11 items-center justify-center gap-2 rounded-xl px-4 text-[14px] font-semibold transition active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-60', v, className)}>
      {children}
    </button>
  );
}

/* ---------------- color picker ---------------- */

const PALETTE = ['#000000', '#3a3a3a', '#6b7280', '#ffffff', '#f5f0eb', '#faf5f1', '#dcaeb5', '#7a2e3f', '#5a1f2d', '#ffaad8', '#f29fce', '#e11d48', '#f59e0b', '#16a34a', '#2563eb', '#7c3aed'];

export function ColorPicker({ value, onChange, swatches = [], allowEmpty, emptyLabel = 'Padrão' }: { value: string; onChange: (v: string) => void; swatches?: { color: string; label: string }[]; allowEmpty?: boolean; emptyLabel?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLButtonElement>(null);
  const [hex, setHex] = useState(value);
  const [last, setLast] = useState(value);
  if (last !== value) { setLast(value); setHex(value); }
  const commit = (v: string) => { if (/^#[0-9a-f]{6}$/i.test(v)) onChange(v.toLowerCase()); };
  return (
    <>
      <button ref={ref} type="button" onClick={() => setOpen(o => !o)}
        className="flex h-12 w-full items-center gap-3 rounded-xl border border-gray-200 bg-white px-2.5 text-left shadow-sm transition hover:border-gray-300">
        <span className="h-8 w-8 shrink-0 rounded-lg ring-1 ring-inset ring-black/10" style={value ? { background: value } : { background: 'repeating-conic-gradient(#e5e7eb 0% 25%, #fff 0% 50%) 50% / 10px 10px' }} />
        <span className="flex-1 font-mono text-[14px] uppercase text-gray-700">{value || emptyLabel}</span>
        <span className="text-[13px] font-semibold text-[#66253a]">Trocar</span>
      </button>
      <Popover anchor={ref} open={open} onClose={() => setOpen(false)} width={296}>
        <div className="space-y-3 p-4">
          {swatches.length > 0 && (
            <div>
              <p className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-gray-400">Cores da loja</p>
              <div className="flex flex-wrap gap-2">
                {swatches.map(s => <Swatch key={s.label} c={s.color} on={s.color === value} title={s.label} onClick={() => { onChange(s.color); setOpen(false); }} />)}
              </div>
            </div>
          )}
          <div>
            <p className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-gray-400">Sugestões</p>
            <div className="grid grid-cols-8 gap-2">
              {PALETTE.map(c => <Swatch key={c} c={c} on={c === value} onClick={() => { onChange(c); setOpen(false); }} />)}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <label className="relative h-11 w-11 shrink-0 cursor-pointer overflow-hidden rounded-xl ring-1 ring-black/10" title="Escolher qualquer cor"
              style={{ background: 'conic-gradient(red, yellow, lime, aqua, blue, magenta, red)' }}>
              <input type="color" value={value || '#ffffff'} onChange={e => onChange(e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" aria-label="Escolher qualquer cor" />
            </label>
            <input value={hex} onChange={e => { setHex(e.target.value); commit(e.target.value); }} className={inputCls + ' h-11 font-mono uppercase'} aria-label="Código da cor" maxLength={7} />
          </div>
          {allowEmpty && value && <button type="button" onClick={() => { onChange(''); setOpen(false); }} className="w-full rounded-lg py-2 text-[13px] font-semibold text-gray-600 hover:bg-gray-100">Voltar para a cor {emptyLabel.toLowerCase()}</button>}
        </div>
      </Popover>
    </>
  );
}

function Swatch({ c, on, onClick, title }: { c: string; on: boolean; onClick: () => void; title?: string }) {
  return (
    <button type="button" onClick={onClick} title={title ?? c} aria-label={title ?? c}
      className={cx('grid h-8 w-8 place-items-center rounded-lg ring-1 ring-inset ring-black/10 transition hover:scale-110', on && 'ring-2 ring-offset-2 ring-[#66253a]')} style={{ background: c }}>
      {on && <Check className="h-4 w-4" style={{ color: ['#ffffff', '#f5f0eb', '#faf5f1'].includes(c) ? '#111' : '#fff' }} />}
    </button>
  );
}

/* ---------------- rich text (bold / italic / link) ---------------- */

export function RichText({ value, onChange }: { value: string; onChange: (html: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const last = useRef(value);
  const [linkOpen, setLinkOpen] = useState(false);
  const [url, setUrl] = useState('');
  const saved = useRef<Range | null>(null);
  useEffect(() => { if (ref.current && value !== last.current) { ref.current.innerHTML = value; last.current = value; } }, [value]);
  useEffect(() => { if (ref.current) ref.current.innerHTML = last.current; }, []);
  const emit = () => { const html = ref.current?.innerHTML ?? ''; if (html === last.current) return; last.current = html; onChange(html === '<br>' ? '' : html); };
  const exec = (cmd: string, arg?: string) => { ref.current?.focus(); document.execCommand(cmd, false, arg); emit(); };
  const openLink = () => { const sel = getSelection(); saved.current = sel && sel.rangeCount ? sel.getRangeAt(0).cloneRange() : null; setUrl(''); setLinkOpen(true); };
  const applyLink = () => {
    const sel = getSelection();
    if (saved.current && sel) { sel.removeAllRanges(); sel.addRange(saved.current); }
    const u = url.trim();
    if (u && (/^\/(?!\/)/.test(u) || /^https?:\/\//i.test(u))) exec('createLink', u);
    setLinkOpen(false);
  };
  const tool = 'grid h-10 w-10 place-items-center rounded-lg text-gray-600 hover:bg-white hover:text-gray-900 hover:shadow-sm';
  return (
    <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm focus-within:border-[#7a2e3f] focus-within:ring-4 focus-within:ring-[#7a2e3f]/15">
      <div className="flex items-center gap-1 border-b border-gray-100 bg-gray-50 px-1.5 py-1">
        <button type="button" className={tool} title="Negrito" aria-label="Negrito" onMouseDown={e => e.preventDefault()} onClick={() => exec('bold')}><Bold className="h-4 w-4" /></button>
        <button type="button" className={tool} title="Itálico" aria-label="Itálico" onMouseDown={e => e.preventDefault()} onClick={() => exec('italic')}><Italic className="h-4 w-4" /></button>
        <button type="button" className={tool} title="Colocar link" aria-label="Colocar link" onMouseDown={e => e.preventDefault()} onClick={openLink}><Link2 className="h-4 w-4" /></button>
        <button type="button" className={tool} title="Tirar link" aria-label="Tirar link" onMouseDown={e => e.preventDefault()} onClick={() => exec('unlink')}><Unlink className="h-4 w-4" /></button>
      </div>
      <AnimatePresence>
        {linkOpen && (
          <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} className="overflow-hidden border-b border-gray-100 bg-gray-50">
            <div className="flex gap-2 p-2">
              <input autoFocus value={url} onChange={e => setUrl(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); applyLink(); } }}
                placeholder="/produtos/ ou https://…" className={inputCls + ' h-10 text-[14px]'} />
              <Btn variant="primary" className="h-10" onClick={applyLink}>OK</Btn>
            </div>
            <p className="px-3 pb-2 text-[12px] text-gray-500">Selecione o texto antes de colocar o link.</p>
          </motion.div>
        )}
      </AnimatePresence>
      <div ref={ref} contentEditable suppressContentEditableWarning onInput={emit} onBlur={emit}
        className="min-h-28 max-h-[60vh] overflow-auto break-words px-3.5 py-3 text-[15px] leading-relaxed text-gray-800 outline-none [&_*]:max-w-full [&_a]:text-[#66253a] [&_a]:underline [&_p]:my-1 [&_.flm-cards]:!block [&_.flm-card]:my-2" />
    </div>
  );
}
