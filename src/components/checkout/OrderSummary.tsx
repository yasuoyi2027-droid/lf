'use client';
import Image from 'next/image';
import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { LoaderCircle, Ticket, X } from 'lucide-react';
import { brl } from '@/lib/money';
import type { CartItem } from '@/lib/cart/store';
import type { CartOffers } from '@/lib/offers/types';
import { DiscountRows } from '@/components/offers/OfferBits';
import { cx } from './ui';

export type SummaryTotals = {
  subtotalCents: number; discounts: CartOffers['discounts']; note: string | null; pixDiscountCents: number; shippingCents: number | null; shippingFree: boolean;
  totalCents: number; maxInstallments: number; method: string | null;
};

export function SummaryItems({ items: own, bumps = [] }: { items: CartItem[]; /** taken at the checkout for a special price */ bumps?: CartItem[] }) {
  const items = [...own.map(i => ({ ...i, bump: false })), ...bumps.map(i => ({ ...i, bump: true }))];
  return (
    <ul className="divide-y divide-black/5">
      <AnimatePresence initial={false}>
        {items.map(it => (
          <motion.li key={(it.bump ? 'b' : '') + it.variantId} layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }} className="flex gap-3 py-3">
            <div className="relative h-[70px] w-14 shrink-0 overflow-hidden rounded-lg bg-bg">
              {it.imageUrl ? <Image src={it.imageUrl} alt="" fill sizes="56px" className="object-cover" /> : null}
              <span className="absolute -right-0 -top-0 flex size-5 items-center justify-center rounded-bl-lg bg-primary-dark text-[11px] font-bold text-white">{it.quantity}</span>
            </div>
            <div className="min-w-0 flex-1 text-sm">
              <p className="line-clamp-2 font-semibold leading-snug">{it.title}</p>
              {it.variantTitle ? <p className="text-xs text-muted">{it.variantTitle}</p> : null}
              {it.bump ? <span className="mt-1 inline-block rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-800">Oferta especial</span> : null}
            </div>
            <div className="text-right text-sm">
              <p className="font-semibold">{brl(it.priceCents * it.quantity)}</p>
              {it.compareAtCents && it.compareAtCents > it.priceCents ? <p className="text-xs text-muted line-through">{brl(it.compareAtCents * it.quantity)}</p> : null}
            </div>
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  );
}

export function CouponBox({ applied, label, error, loading, onApply, onRemove }: {
  applied: string | null; label: string | null; error: string | null; loading: boolean; onApply: (code: string) => void; onRemove: () => void;
}) {
  const [code, setCode] = useState('');
  if (applied) {
    return (
      <div className="flex items-center justify-between rounded-xl bg-emerald-50 px-3 py-2.5 text-sm">
        <span className="flex items-center gap-2 font-semibold text-emerald-800"><Ticket className="size-4" />{applied}{label ? <span className="font-normal text-emerald-700">· {label}</span> : null}</span>
        <button type="button" onClick={onRemove} aria-label="Remover cupom" className="rounded-full p-1 text-emerald-800 hover:bg-emerald-100"><X className="size-4" /></button>
      </div>
    );
  }
  return (
    <form onSubmit={e => { e.preventDefault(); if (code.trim()) onApply(code.trim().toUpperCase()); }}>
      <div className="flex gap-2">
        <input value={code} onChange={e => setCode(e.target.value.toUpperCase())} placeholder="Cupom de desconto" aria-label="Cupom de desconto" maxLength={40}
          className={cx('h-11 min-w-0 flex-1 rounded-xl border bg-white px-3 text-sm uppercase outline-none focus:border-primary-dark focus:ring-4 focus:ring-primary/30', error ? 'border-red-400' : 'border-black/15')} />
        <button type="submit" disabled={loading || !code.trim()} className="h-11 rounded-xl border border-primary-dark px-4 text-xs font-bold uppercase tracking-wider text-primary-dark transition hover:bg-primary-dark hover:text-white disabled:opacity-50">
          {loading ? <LoaderCircle className="size-4 animate-spin" /> : 'Aplicar'}
        </button>
      </div>
      {error ? <p className="mt-1.5 text-xs font-medium text-red-600">{error}</p> : null}
    </form>
  );
}

export function SummaryTotalsView({ t, loading }: { t: SummaryTotals; loading?: boolean }) {
  const Row = ({ label, value, className }: { label: string; value: string; className?: string }) => (
    <div className={cx('flex items-center justify-between text-sm', className)}><span className="text-muted">{label}</span><span className="font-medium">{value}</span></div>
  );
  return (
    <div className={cx('space-y-2 transition-opacity', loading && 'opacity-60')}>
      <Row label="Subtotal" value={brl(t.subtotalCents)} />
      <DiscountRows offers={t} />
      <Row label="Frete" value={t.shippingCents == null ? 'Informe o CEP' : t.shippingFree || t.shippingCents === 0 ? 'Grátis' : brl(t.shippingCents)} className={t.shippingFree ? '[&>span:last-child]:text-emerald-700' : ''} />
      {t.pixDiscountCents > 0 ? <Row label="Desconto Pix" value={`−${brl(t.pixDiscountCents)}`} className="[&>span:last-child]:text-emerald-700" /> : null}
      <div className="flex items-end justify-between border-t border-black/10 pt-3">
        <span className="text-base font-bold">Total</span>
        <div className="text-right">
          <motion.p key={t.totalCents} initial={{ opacity: 0.4, y: -3 }} animate={{ opacity: 1, y: 0 }} className="text-xl font-bold text-primary-dark">{brl(t.totalCents)}</motion.p>
          {t.method !== 'pix' && t.maxInstallments > 1 ? <p className="text-xs text-muted">ou {t.maxInstallments}x de {brl(Math.round(t.totalCents / t.maxInstallments))} sem juros</p> : null}
        </div>
      </div>
    </div>
  );
}
