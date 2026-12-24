'use client';
import Image from 'next/image';
import { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ChevronDown, X, Zap } from 'lucide-react';
import { brl } from '@/lib/money';
import type { BumpView } from '@/lib/offers/types';
import { PiecePicker } from '@/components/offers/PiecePicker';
import { cx } from './ui';

/**
 * Order bump: adds the piece to this order for a special price. A piece with few options has a list and one tap; one with
 * many (prints x sizes) opens the photos, then the sizes.
 */
export function BumpCard({ b, variantId, onChange }: { b: BumpView; variantId: number | null; onChange: (variantId: number | null) => void }) {
  const [pick, setPick] = useState(b.product.variants[0].id);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const on = variantId != null;
  const many = b.product.variants.length > 6;
  const v = b.product.variants.find(x => x.id === (variantId ?? pick)) ?? b.product.variants[0];
  const regular = Math.max(v.priceCents, v.compareAtCents ?? 0);
  const photo = v.imageUrl ?? b.product.imageUrl;
  return (
    <motion.div ref={box} layout="position" className={cx('overflow-hidden rounded-2xl border-2 border-dashed transition-colors', on ? 'border-emerald-600 bg-emerald-50' : 'border-primary-dark/50 bg-white')}>
      <p className={cx('flex items-center gap-1.5 px-4 py-2 text-[13px] font-bold', on ? 'bg-emerald-600 text-white' : 'bg-primary-dark text-white')}><Zap className="size-4" aria-hidden />{on ? 'Incluído no seu pedido' : b.title}</p>
      <div className="flex gap-3 p-3.5">
        <div className="relative h-[92px] w-[70px] shrink-0 overflow-hidden rounded-lg bg-bg">{photo ? <Image src={photo} alt={b.product.title} fill sizes="70px" className="object-cover" /> : null}</div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold leading-tight">{b.product.title}</p>
          {many && on ? <p className="mt-0.5 text-[13px] leading-snug">{v.label}</p> : b.text ? <p className="mt-0.5 text-[13px] leading-snug text-muted">{b.text}</p> : null}
          <p className="mt-1 text-base font-bold text-primary-dark">{regular > b.priceCents ? <s className="mr-1.5 text-xs font-normal text-muted">{brl(regular)}</s> : null}{brl(b.priceCents)}</p>
          {many && on && !open ? <button type="button" onClick={() => setOpen(true)} className="-ml-1 min-h-9 px-1 text-[13px] font-semibold text-primary-dark underline underline-offset-2">Trocar modelo ou tamanho</button> : null}
          {!many && b.product.variants.length > 1 ? (
            <select value={v.id} aria-label={`Opção de ${b.product.title}`} onChange={e => { const id = Number(e.target.value); setPick(id); if (on) onChange(id); }} className="mt-2 h-11 w-full rounded-xl border border-black/15 bg-white px-3 text-[14px]">
              {b.product.variants.map(x => <option key={x.id} value={x.id}>{x.label}</option>)}
            </select>
          ) : null}
        </div>
      </div>
      {/* the photos took a lot of room: after they close, bring her back to the piece she added */}
      <AnimatePresence initial={false} onExitComplete={() => { if (on) box.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }}>
        {many && open ? (
          <motion.div key="pick" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.25 }} className="overflow-hidden">
            <div className="border-t border-dashed border-primary-dark/30 bg-white px-3.5 pb-4 pt-3"><PiecePicker variants={b.product.variants} onPick={x => { setOpen(false); onChange(x.id); }} /></div>
          </motion.div>
        ) : null}
      </AnimatePresence>
      {many && !on ? (
        <button type="button" aria-expanded={open} onClick={() => setOpen(o => !o)} className="flex min-h-12 w-full items-center gap-3 border-t border-dashed border-primary-dark/30 px-4 py-3 text-left text-sm font-bold text-primary-dark">
          <span className="grid size-6 shrink-0 place-items-center rounded-md border-2 border-primary-dark bg-white">{open ? <X className="size-4" /> : null}</span>
          <span className="flex-1">{open ? 'Fechar sem adicionar' : `Sim, quero por ${brl(b.priceCents)}`}</span>
          {open ? null : <ChevronDown className="size-5" aria-hidden />}
        </button>
      ) : (
        <button type="button" role="checkbox" aria-checked={on} onClick={() => { setOpen(false); onChange(on ? null : v.id); }}
          className={cx('flex min-h-12 w-full items-center gap-3 border-t border-dashed px-4 py-3 text-left text-sm font-bold', on ? 'border-emerald-600/40 text-emerald-800' : 'border-primary-dark/30 text-primary-dark')}>
          <span className={cx('grid size-6 shrink-0 place-items-center rounded-md border-2', on ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-primary-dark bg-white')}>{on ? <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }}><Check className="size-4" /></motion.span> : null}</span>
          {on ? 'Adicionado. Toque para tirar' : `Sim, quero por ${brl(b.priceCents)}`}
        </button>
      )}
    </motion.div>
  );
}
