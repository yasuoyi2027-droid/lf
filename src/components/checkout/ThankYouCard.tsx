'use client';
import { useState } from 'react';
import { motion } from 'motion/react';
import { Check, Copy, Gift } from 'lucide-react';
import { cart } from '@/lib/cart/store';
import type { ThankYouOffer } from '@/lib/offers';
import { OfferCard } from '@/components/offers/OfferBits';
import { Clock, useTimeLeft } from '@/components/offers/SmallParts';

/** Coupon for the next purchase, with the real deadline of the coupon, plus pieces that go with what was bought. */
export function ThankYouCard({ offer, preview }: { offer: ThankYouOffer; preview?: boolean }) {
  const [copied, setCopied] = useState(false);
  const until = new Date(offer.endsAt).getTime();
  const left = useTimeLeft(until);
  if (left?.over) return null;
  const use = () => { if (!preview) cart.setCoupon(offer.code); };
  const copy = async () => {
    try { await navigator.clipboard.writeText(offer.code); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* the code is on the screen */ }
  };
  return (
    <motion.section initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }} className="overflow-hidden rounded-card bg-white shadow-[0_1px_2px_rgba(0,0,0,.04)]" aria-label={offer.title}>
      <div className="px-5 py-6 text-center text-white" style={{ background: 'linear-gradient(135deg, var(--color-primary), var(--color-primary-dark))' }}>
        <motion.span animate={{ rotate: [0, -8, 8, -4, 0] }} transition={{ delay: 1, duration: 0.8 }} className="mx-auto mb-2 grid size-12 place-items-center rounded-full bg-white/15"><Gift className="size-6" aria-hidden /></motion.span>
        <h2 className="text-xl font-bold">{offer.title}</h2>
        {offer.text ? <p className="mx-auto mt-1 max-w-md text-sm text-white/90">{offer.text}</p> : null}
        <button type="button" onClick={copy} className="mx-auto mt-4 flex max-w-full flex-wrap items-center justify-center gap-x-3 gap-y-2 rounded-2xl border-2 border-dashed border-white/60 bg-white/10 px-4 py-3">
          <span className="text-left"><span className="block text-[22px] font-extrabold leading-none">{offer.percent}% OFF</span><span className="mt-1 block font-mono text-sm tracking-widest">{offer.code}</span></span>
          <span className="flex items-center gap-1 text-xs font-bold">{copied ? <><Check className="size-4" />Copiado</> : <><Copy className="size-4" />Copiar</>}</span>
        </button>
        <p className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wider text-white/80">Vale por</p>
        <Clock until={until} dark />
        {/* full page load on purpose: this page's address has a private token and must not stay in the ad scripts */}
        <a href="/produtos/" onClick={use} className="mx-auto mt-5 flex h-12 w-full max-w-xs items-center justify-center rounded-full bg-white text-sm font-bold text-primary-dark">Usar meu cupom agora</a>
      </div>
      {offer.items.length ? (
        <div className="p-4">
          <p className="mb-3 text-sm font-bold">Combina com o que você comprou</p>
          <div className="flex gap-3 overflow-x-auto pb-2 [scrollbar-width:thin]">{offer.items.map(p => <OfferCard key={p.id} p={p} width={156} onAdded={() => { use(); if (!preview) setTimeout(() => location.assign('/checkout/'), 700); }} />)}</div>
          <p className="mt-2 text-xs text-muted">Ao adicionar, o cupom já entra no carrinho.</p>
        </div>
      ) : null}
    </motion.section>
  );
}
