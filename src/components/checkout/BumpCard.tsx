'use client';
import Image from 'next/image';
import { useState } from 'react';
import { motion } from 'motion/react';
import { Check, Zap } from 'lucide-react';
import { brl } from '@/lib/money';
import type { BumpView } from '@/lib/offers/types';
import { cx } from './ui';

/** Order bump: one tap adds the piece to this order for a special price. */
export function BumpCard({ b, variantId, onChange }: { b: BumpView; variantId: number | null; onChange: (variantId: number | null, at?: { x: number; y: number }) => void }) {
  const [pick, setPick] = useState(b.product.variants[0].id);
  const on = variantId != null;
  const v = b.product.variants.find(x => x.id === (variantId ?? pick)) ?? b.product.variants[0];
  const regular = Math.max(v.priceCents, v.compareAtCents ?? 0);
  return (
    <motion.div layout="position" className={cx('overflow-hidden rounded-2xl border-2 border-dashed transition-colors', on ? 'border-emerald-600 bg-emerald-50' : 'border-primary-dark/50 bg-white')}>
      <p className={cx('flex items-center gap-1.5 px-4 py-2 text-[13px] font-bold', on ? 'bg-emerald-600 text-white' : 'bg-primary-dark text-white')}><Zap className="size-4" aria-hidden />{on ? 'Incluído no seu pedido' : b.title}</p>
      <div className="flex gap-3 p-3.5">
        <div className="relative h-[92px] w-[70px] shrink-0 overflow-hidden rounded-lg bg-bg">{(v.imageUrl ?? b.product.imageUrl) ? <Image src={(v.imageUrl ?? b.product.imageUrl)!} alt={b.product.title} fill sizes="70px" className="object-cover" /> : null}</div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold leading-tight">{b.product.title}</p>
          {b.text ? <p className="mt-0.5 text-[13px] leading-snug text-muted">{b.text}</p> : null}
          <p className="mt-1 text-base font-bold text-primary-dark">{regular > b.priceCents ? <s className="mr-1.5 text-xs font-normal text-muted">{brl(regular)}</s> : null}{brl(b.priceCents)}</p>
          {b.product.variants.length > 1 ? (
            <select value={v.id} aria-label={`Opção de ${b.product.title}`} onChange={e => { const id = Number(e.target.value); setPick(id); if (on) onChange(id); }} className="mt-2 h-11 w-full rounded-xl border border-black/15 bg-white px-3 text-[14px]">
              {b.product.variants.map(x => <option key={x.id} value={x.id}>{x.label}</option>)}
            </select>
          ) : null}
        </div>
      </div>
      <button type="button" role="checkbox" aria-checked={on} onClick={e => { const r = e.currentTarget.getBoundingClientRect(); onChange(on ? null : v.id, { x: r.left + r.width / 2, y: r.top }); }}
        className={cx('flex min-h-12 w-full items-center gap-3 border-t border-dashed px-4 py-3 text-left text-sm font-bold', on ? 'border-emerald-600/40 text-emerald-800' : 'border-primary-dark/30 text-primary-dark')}>
        <span className={cx('grid size-6 shrink-0 place-items-center rounded-md border-2', on ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-primary-dark bg-white')}>{on ? <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }}><Check className="size-4" /></motion.span> : null}</span>
        {on ? 'Adicionado. Toque para tirar' : `Sim, quero por ${brl(b.priceCents)}`}
      </button>
    </motion.div>
  );
}
