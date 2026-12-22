'use client';
// Offer widgets shared by the cart drawer, the checkout, the thank-you page and the previews in the admin.
import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Gift, LoaderCircle, Percent, Plus, Tag, Ticket, Truck, X } from 'lucide-react';
import { brl } from '@/lib/money';
import { cart } from '@/lib/cart/store';
import { pieces, type BarState, type CartOffers, type OfferProduct, type PromoState } from '@/lib/offers/types';

export const ACTION = 'var(--action, var(--color-primary-dark))';
const soft = (n: number) => `color-mix(in srgb, var(--color-pink) ${n}%, #fff)`;

/* ---------- prize bar ---------- */

export function GoalBar({ bar }: { bar: BarState }) {
  const last = bar.goals[bar.goals.length - 1].at;
  return (
    <div className="rounded-2xl border border-black/[.07] bg-white px-4 pb-3 pt-3" role="status">
      <AnimatePresence mode="wait" initial={false}>
        <motion.p key={bar.message} initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -5 }} transition={{ duration: 0.18 }}
          className="m-0 flex items-center justify-center gap-1.5 text-center text-[13px] font-semibold" style={bar.done ? { color: '#14532d' } : undefined}>
          {bar.done && <Check className="size-4" aria-hidden />}{bar.message}
        </motion.p>
      </AnimatePresence>
      <div className="relative mx-3 mt-4 h-2.5 rounded-full" style={{ background: soft(45) }}>
        <motion.div className="relative h-full overflow-hidden rounded-full" style={{ background: ACTION }} initial={{ width: 0 }} animate={{ width: `${bar.progress}%` }} transition={{ type: 'spring', stiffness: 90, damping: 18 }}>
          <motion.span aria-hidden className="absolute inset-y-0 w-10 bg-gradient-to-r from-transparent via-white/45 to-transparent" animate={{ x: ['-40px', '420px'] }} transition={{ duration: 1.8, repeat: Infinity, repeatDelay: 1.6, ease: 'easeInOut' }} />
        </motion.div>
        {bar.goals.map(g => {
          const I = g.icon === 'truck' ? Truck : Percent;
          return (
            <motion.span key={g.at} aria-hidden className="absolute top-1/2 grid size-7 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2" initial={false}
              animate={g.reached ? { scale: [1, 1.35, 1] } : { scale: 1 }} transition={{ duration: 0.5 }}
              style={{ left: `${(g.at / last) * 100}%`, background: g.reached ? ACTION : '#fff', color: g.reached ? '#fff' : ACTION, borderColor: g.reached ? '#fff' : soft(80) }}>
              {g.reached ? <Check className="size-3.5" /> : <I className="size-3.5" />}
            </motion.span>
          );
        })}
      </div>
      <div className="relative mx-3 mt-4 h-8 text-[11px] leading-tight">
        {bar.goals.map((g, i) => (
          <span key={g.at} className="absolute whitespace-nowrap" style={{ left: `${(g.at / last) * 100}%`, transform: i === bar.goals.length - 1 ? 'translateX(calc(-100% + 14px))' : 'translateX(-50%)', textAlign: i === bar.goals.length - 1 ? 'right' : 'center' }}>
            <b className="block">{g.label}</b><span className="text-black/60">{bar.basis === 'pieces' ? pieces(g.at) : brl(g.at)}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

/* ---------- "leve 3 por" progress ---------- */

export function PromoCard({ p, onNavigate }: { p: PromoState; onNavigate?: () => void }) {
  const got = p.times > 0;
  const filled = p.need === 0 ? p.qty : p.qty - p.need;
  return (
    <motion.div layout="position" className="flex items-center gap-3 rounded-2xl border px-3.5 py-3" style={got ? { background: '#e8f5ee', borderColor: '#bfe3cd' } : { background: '#fff', borderColor: 'rgba(0,0,0,.07)' }}>
      <span className="grid size-9 shrink-0 place-items-center rounded-full" style={got ? { background: '#1f7a4a', color: '#fff' } : { background: soft(35), color: ACTION }}>{got ? <Check className="size-[18px]" /> : <Tag className="size-[18px]" />}</span>
      <div className="min-w-0 flex-1 text-[13px] leading-snug">
        <b className="block">{p.name}</b>
        <span className="text-black/65">
          {got ? <>Promoção aplicada: você economiza <b className="text-[#14532d]">{brl(p.discountCents)}</b></> : p.need > 0 ? <>{p.need === 1 ? 'Falta' : 'Faltam'} <b>{pieces(p.need)}</b> para ganhar</> : 'As peças escolhidas já estão por um preço melhor'}
        </span>
        {!got && p.qty <= 8 && (
          <span className="mt-1.5 flex gap-1" aria-hidden>
            {Array.from({ length: p.qty }, (_, i) => <motion.span key={i} initial={false} animate={{ backgroundColor: i < filled ? '#1f7a4a' : 'rgba(0,0,0,.12)' }} className="h-1.5 w-7 rounded-full" />)}
          </span>
        )}
      </div>
      {!got && p.need > 0 && <Link href={p.href} onClick={onNavigate} className="shrink-0 rounded-full px-3.5 py-2 text-[12px] font-bold" style={{ background: ACTION, color: '#fff' }}>Ver peças</Link>}
    </motion.div>
  );
}

/* ---------- coupon ---------- */

export function CouponField({ applied, label, error, loading, onApply, onRemove }: { applied: string | null; label: string | null; error: string | null; loading: boolean; onApply: (c: string) => void; onRemove: () => void }) {
  const [code, setCode] = useState('');
  if (applied) {
    return (
      <motion.div initial={{ scale: 0.96, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-[13px]" style={{ background: '#e8f5ee', color: '#14532d' }}>
        <span className="flex min-w-0 items-center gap-2 font-bold"><Ticket className="size-4" /><span className="truncate">{applied}</span>{label && <span className="shrink-0 font-normal">· {label}</span>}</span>
        <button type="button" onClick={onRemove} aria-label="Remover cupom" className="grid size-9 place-items-center rounded-full border-0 bg-transparent"><X className="size-4" /></button>
      </motion.div>
    );
  }
  return (
    <form onSubmit={e => { e.preventDefault(); if (code.trim()) onApply(code.trim().toUpperCase()); }}>
      <div className="flex gap-2">
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">Cupom de desconto</span>
          <Ticket className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-black/40" aria-hidden />
          <input value={code} onChange={e => setCode(e.target.value.toUpperCase())} placeholder="Tem um cupom?" maxLength={40} autoComplete="off" autoCapitalize="characters"
            className="h-11 w-full rounded-xl border bg-white pl-9 pr-3 text-[16px] uppercase outline-none placeholder:normal-case sm:text-[14px]" style={{ borderColor: error ? '#dc2626' : 'rgba(0,0,0,.15)' }} aria-invalid={!!error} />
        </label>
        <button type="submit" disabled={loading || !code.trim()} className="grid h-11 min-w-[86px] place-items-center rounded-xl border bg-white px-4 text-[13px] font-bold disabled:opacity-50" style={{ borderColor: ACTION, color: ACTION }}>
          {loading ? <LoaderCircle className="size-4 animate-spin" aria-label="Conferindo" /> : 'Aplicar'}
        </button>
      </div>
      {error && <p role="alert" className="m-0 mt-1.5 text-[12px] font-medium text-red-700">{error}</p>}
    </form>
  );
}

/* ---------- discount lines ---------- */

export function DiscountRows({ offers }: { offers: Pick<CartOffers, 'discounts' | 'note'> }) {
  return (
    <>
      <AnimatePresence initial={false}>
        {offers.discounts.filter(d => d.cents > 0).map(d => (
          <motion.div key={`${d.kind}-${d.id ?? d.label}`} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
            <div className="flex items-baseline justify-between gap-3 py-1 text-[14px]"><span className="min-w-0 text-black/65">{d.label}</span><b className="shrink-0 text-[#1f7a4a]">−{brl(d.cents)}</b></div>
          </motion.div>
        ))}
      </AnimatePresence>
      {offers.note && <p className="m-0 mt-1 text-[12px] leading-snug text-black/60">{offers.note}</p>}
    </>
  );
}

export function Savings({ cents }: { cents: number }) {
  if (cents < 100) return null;
  return <motion.p key={cents} initial={{ scale: 0.97 }} animate={{ scale: 1 }} className="m-0 flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-[13px] font-semibold" style={{ background: '#e8f5ee', color: '#14532d' }}><Gift className="size-4" aria-hidden />Você está economizando {brl(cents)}</motion.p>;
}

/* ---------- product with quick size choice ---------- */

export function OfferCard({ p, onNavigate, width = 150, onAdded }: { p: OfferProduct; onNavigate?: () => void; width?: number | string; onAdded?: (p: OfferProduct, cents: number) => void }) {
  const [open, setOpen] = useState(false);
  const [ok, setOk] = useState(false);
  const add = (v: OfferProduct['variants'][number]) => {
    cart.add({ variantId: v.id, productId: p.id, handle: p.handle, title: p.title, variantTitle: v.label, imageUrl: v.imageUrl ?? p.imageUrl, priceCents: v.priceCents, compareAtCents: v.compareAtCents, maxStock: v.maxStock }, 1, false);
    onAdded?.(p, v.priceCents);
    setOk(true); setOpen(false);
    setTimeout(() => setOk(false), 1500);
  };
  return (
    <div className="relative flex shrink-0 flex-col overflow-hidden rounded-2xl border border-black/[.07] bg-white" style={{ width }}>
      <Link href={`/produtos/${p.handle}/`} onClick={onNavigate} className="relative block aspect-[3/4] w-full bg-black/5">{p.imageUrl && <Image src={p.imageUrl} alt={p.title} fill sizes="180px" className="object-cover" />}</Link>
      <div className="flex flex-1 flex-col gap-1 p-2.5">
        <p className="m-0 line-clamp-2 min-h-[2.4em] text-[12px] leading-tight">{p.title}</p>
        <p className="m-0 mt-auto text-[14px] font-bold" style={{ color: ACTION }}>{p.compareAtCents && <s className="mr-1 text-[11px] font-normal text-black/55">{brl(p.compareAtCents)}</s>}{brl(p.priceCents)}</p>
        <button type="button" onClick={() => (p.variants.length === 1 ? add(p.variants[0]) : setOpen(true))} className="flex h-10 items-center justify-center gap-1 rounded-full border text-[12px] font-bold"
          style={ok ? { background: '#1f7a4a', color: '#fff', borderColor: '#1f7a4a' } : { background: '#fff', color: ACTION, borderColor: ACTION }}>
          {ok ? <><Check className="size-4" />No carrinho</> : <><Plus className="size-4" />Adicionar</>}
        </button>
      </div>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'tween', duration: 0.22 }} className="absolute inset-0 flex flex-col bg-white p-2.5">
            <div className="flex items-center justify-between text-[12px] font-bold">Escolha<button type="button" onClick={() => setOpen(false)} aria-label="Voltar" className="grid size-8 place-items-center rounded-full border-0 bg-transparent"><X className="size-4" /></button></div>
            <div className="mt-1 flex flex-1 flex-col gap-1.5 overflow-y-auto">
              {p.variants.map(v => <button key={v.id} type="button" onClick={() => add(v)} className="min-h-10 shrink-0 rounded-xl border border-black/15 bg-white px-2 py-1.5 text-[12px] font-semibold leading-tight">{v.label || 'Único'}</button>)}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
