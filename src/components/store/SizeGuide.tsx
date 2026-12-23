'use client';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Ruler, X } from 'lucide-react';
import { USUAL, covers, suggestSize, type Fit, type MySize, type SizeTable } from '@/lib/sizes';
import { normSize } from '@/lib/colors';
import { useEscape, useLockScroll } from './useLockScroll';

const KEY = 'lf_size';
const ACTION = { color: 'var(--action)' };
const FITS: [Fit, string][] = [['tight', 'Mais justa'], ['normal', 'Normal'], ['loose', 'Soltinha']];
const readMine = (): MySize | null => { try { const v = JSON.parse(localStorage.getItem(KEY) || 'null') as MySize | null; return v && (USUAL as readonly string[]).includes(v.usual) ? v : null; } catch { return null; } };

type Props = {
  title: string; html: string; table: SizeTable | null;
  /** sizes sold now (option values) with their stock */
  options: { value: string; available: boolean }[];
  current?: string; onPick: (value: string) => void;
  /** another link on the same line (quick view: "Ver mais detalhes") */ extra?: React.ReactNode;
};

/** "Qual é o meu tamanho?" + the measures of the piece + the guide written in Personalizar loja. */
export function SizeHelp({ title, html, table, options, current, onPick, extra }: Props) {
  const [open, setOpen] = useState(false);
  const [mine, setMine] = useState<MySize | null>(null);
  useEffect(() => { setMine(readMine()); }, [open]);
  // every size the piece is made in: the table can list one that is not sold right now
  const sizes = [...new Set([...(table?.sizes ?? []), ...options.map(o => normSize(o.value))].map(s => normSize(s)))];
  const canSuggest = sizes.some(s => covers(s));
  if (!html && !table && !canSuggest) return extra ? <div className="mt-3">{extra}</div> : null;
  const known = mine && canSuggest ? suggestSize(sizes, table, mine) : null;
  const match = known?.size ? options.find(o => normSize(o.value) === known.size) : undefined;
  return (
    <>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
        <button type="button" onClick={() => setOpen(true)} className="flex min-h-10 items-center gap-2 border-0 bg-transparent p-0 text-[13px] font-semibold underline underline-offset-4" style={ACTION}>
          <Ruler className="size-4" aria-hidden />{canSuggest ? 'Qual é o meu tamanho?' : title}
        </button>
        {extra}
        {match && sizes.length > 1 && (match.value === current
          ? <span className="text-[13px] text-black/70">Este deve ser o seu tamanho</span>
          : match.available && <button type="button" onClick={() => onPick(match.value)} className="min-h-10 border-0 bg-transparent p-0 text-[13px] text-black/75">O seu deve ser o <b className="underline">{known!.size}</b></button>)}
      </div>
      <Sheet open={open} onClose={() => setOpen(false)} title={canSuggest ? 'Qual é o meu tamanho?' : title}>
        {canSuggest && <Finder sizes={sizes} table={table} options={options} initial={mine} onPick={v => { onPick(v); setOpen(false); }} />}
        {table && <Measures table={table} />}
        {html && <>{(canSuggest || table) && <h3 className="mb-2 mt-6 text-[15px] font-bold">{title}</h3>}
          <div className="ts-rte overflow-x-auto text-[14px] leading-relaxed [&_td]:border [&_td]:border-black/10 [&_td]:px-3 [&_td]:py-2 [&_th]:border [&_th]:border-black/10 [&_th]:px-3 [&_th]:py-2" dangerouslySetInnerHTML={{ __html: html }} /></>}
      </Sheet>
    </>
  );
}

function Finder({ sizes, table, options, initial, onPick }: { sizes: string[]; table: SizeTable | null; options: Props['options']; initial: MySize | null; onPick: (v: string) => void }) {
  const [usual, setUsual] = useState(initial?.usual ?? '');
  const [fit, setFit] = useState<Fit>(initial?.fit ?? 'normal');
  const [m, setM] = useState({ bust: initial?.bust?.toString() ?? '', waist: initial?.waist?.toString() ?? '', hip: initial?.hip?.toString() ?? '' });
  const num = (v: string) => { const n = Number(v); return n >= 40 && n <= 200 ? n : undefined; };
  const my: MySize | null = usual ? { usual, fit, bust: num(m.bust), waist: num(m.waist), hip: num(m.hip) } : null;
  const s = my ? suggestSize(sizes, table, my) : null;
  const save = JSON.stringify(my);
  useEffect(() => { if (save !== 'null') try { localStorage.setItem(KEY, save); } catch { /* private mode */ } }, [save]);
  const option = s?.size ? options.find(o => normSize(o.value) === s.size) : undefined;
  const chip = (on: boolean) => ({ className: 'min-h-11 min-w-12 rounded-full border px-4 text-[14px] font-semibold', style: on ? { background: 'var(--action)', borderColor: 'var(--action)', color: '#fff' } : { background: '#fff', borderColor: 'rgba(0,0,0,.18)', color: '#222' } });
  return (
    <div>
      <p className="m-0 mb-2 text-[14px] font-semibold">Que número de calça você usa?</p>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Número que você usa">
        {USUAL.map(u => <button key={u} type="button" role="radio" aria-checked={usual === u} onClick={() => setUsual(u)} {...chip(usual === u)}>{u}</button>)}
      </div>
      {sizes.length > 1 && <>
        <p className="m-0 mb-2 mt-4 text-[14px] font-semibold">Como você gosta da roupa?</p>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Como você gosta da roupa">
          {FITS.map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={fit === k} onClick={() => setFit(k)} {...chip(fit === k)}>{l}</button>)}
        </div>
      </>}
      {table && (
        <details className="mt-4">
          <summary className="cursor-pointer py-2 text-[13px] font-semibold underline underline-offset-4" style={ACTION}>Sei as minhas medidas</summary>
          <div className="mt-1 grid grid-cols-3 gap-2">
            {([['bust', 'Busto'], ['waist', 'Cintura'], ['hip', 'Quadril']] as const).map(([k, l]) => (
              <label key={k} className="text-[12px] font-semibold">{l} (cm)
                <input inputMode="numeric" value={m[k]} onChange={e => setM({ ...m, [k]: e.target.value.replace(/\D/g, '').slice(0, 3) })} className="mt-1 block h-11 w-full rounded-xl border border-black/15 bg-white px-3 text-[16px] font-normal outline-none focus:border-black/40" />
              </label>
            ))}
          </div>
        </details>
      )}
      <AnimatePresence mode="wait">
        {s && (
          <motion.div key={(s.size ?? 'x') + usual} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-4 rounded-2xl p-4" style={{ background: 'var(--color-bg)' }} role="status">
            {s.size ? (
              <>
                <p className="m-0 text-[15px]">{s.size === 'Único' ? <>É <b>tamanho único</b> e deve servir em você.</> : <>O seu tamanho deve ser o <b className="text-[22px]" style={ACTION}>{s.size}</b></>}</p>
                {s.notes.map(n => <p key={n} className="m-0 mt-1 text-[13px] text-black/70">{n}</p>)}
                {option?.available ? <button type="button" onClick={() => onPick(option.value)} className="btn-pill mt-3" style={{ width: '100%' }}>{s.size === 'Único' ? 'Entendi' : `Escolher o ${s.size}`}</button>
                  : <p className="m-0 mt-2 text-[13px] font-semibold">{option ? `O ${s.size} está esgotado agora. Escolha esse tamanho para pedir um aviso quando chegar.` : `Agora não temos o ${s.size} nesta peça.`}</p>}
              </>
            ) : <p className="m-0 text-[14px]">Pela nossa tabela, esta peça não tem um tamanho para quem usa {usual}. Confira as medidas abaixo.</p>}
            <p className="m-0 mt-2 text-[12px] text-black/55">É uma indicação. As medidas da peça podem variar um pouco.</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function Measures({ table }: { table: SizeTable }) {
  return (
    <>
      <h3 className="mb-1 mt-6 text-[15px] font-bold">Medidas da peça</h3>
      <p className="m-0 mb-2 text-[12px] text-black/60">São as medidas da roupa, não do corpo.</p>
      <div className="overflow-x-auto rounded-2xl border border-black/10">
        <table className="w-full border-collapse text-[11px] sm:text-[13px]">
          <thead><tr style={{ background: 'var(--color-bg)' }}><th className="px-1.5 py-2.5 sm:px-2.5 text-left font-semibold">Tamanho</th>{table.sizes.map((s, i) => <th key={i} className="px-1.5 py-2.5 sm:px-2.5 text-left font-bold">{s}</th>)}</tr></thead>
          <tbody>{table.rows.map((r, i) => <tr key={i} className="border-t border-black/10 align-top"><th className="px-1.5 py-2.5 sm:px-2.5 text-left font-semibold">{r.label}</th>{r.cells.map((c, k) => <td key={k} className="px-1.5 py-2.5 sm:px-2.5">{c.split(' · ').map(x => <span key={x} className="block">{x.replace(/ (?=cm\b)/g, "\u00a0")}</span>)}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </>
  );
}

function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  useLockScroll(open);
  useEscape(open, onClose);
  if (typeof document === 'undefined') return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[90] grid items-end justify-items-center bg-black/45 sm:items-center sm:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.div role="dialog" aria-modal="true" aria-label={title} onClick={e => e.stopPropagation()} className="max-h-[88dvh] w-full max-w-xl overflow-y-auto overscroll-contain rounded-t-3xl bg-white p-5 sm:rounded-3xl"
            initial={{ y: 40 }} animate={{ y: 0 }} exit={{ y: 40 }} transition={{ type: 'spring', stiffness: 380, damping: 34 }}>
            <div className="mb-3 flex items-center justify-between"><h2 className="m-0 text-[18px] font-bold">{title}</h2><button type="button" onClick={onClose} aria-label="Fechar" className="grid size-11 place-items-center rounded-full border-0 bg-black/5"><X className="size-4" /></button></div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.querySelector('.lf') ?? document.body,
  );
}
