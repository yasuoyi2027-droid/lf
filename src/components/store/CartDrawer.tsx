'use client';
import Link from 'next/link';
import Image from 'next/image';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useCart, type CartItem } from '@/lib/cart/store';
import { brl } from '@/lib/money';
import { CouponField, DiscountRows, GoalBar, OfferCard, PromoCard, Savings } from '@/components/offers/OfferBits';
import { useCartPricing } from '@/components/offers/useCartPricing';
import type { OfferProduct } from '@/lib/offers/types';
import { CloseCircle, Info, Trash } from './icons';
import { beacon, pixelAddToCart } from './beacon';
import { useStore } from './StoreProvider';
import { useEscape, useLockScroll } from './useLockScroll';
import { useThemeTexts } from './ThemeTexts';

/** Suggestions for the pieces in the cart; asked again only when the set of products changes. */
function Suggestions({ productIds, variantIds = [], onNavigate }: { productIds: number[]; variantIds?: number[]; onNavigate: () => void }) {
  const [d, setD] = useState<{ title: string; items: OfferProduct[] } | null>(null);
  const key = [...new Set(productIds)].sort((a, b) => a - b).join(',');
  const inCart = useRef(variantIds); // read when asking, without asking again: the card she just used must not vanish under her finger
  useEffect(() => { inCart.current = variantIds; });
  useEffect(() => {
    const ctl = new AbortController();
    fetch('/api/store/cart-recs/', { method: 'POST', headers: { 'content-type': 'application/json' }, signal: ctl.signal, body: JSON.stringify({ productIds: key ? key.split(',').map(Number) : [], variantIds: inCart.current.slice(0, 100) }) })
      .then(r => (r.ok ? r.json() : null)).then(j => { if (j) setD(j); }).catch(() => {});
    return () => ctl.abort();
  }, [key]);
  if (!d?.items.length) return null;
  return (
    <motion.section initial={{ opacity: 0 }} animate={{ opacity: 1 }} aria-label={d.title}>
      <p className="m-0 mb-2.5 text-[14px] font-bold">{d.title}</p>
      <div className="-mx-5 flex snap-x gap-2.5 overflow-x-auto px-5 pb-2 [scrollbar-width:thin]">
        {d.items.map(p => <div key={`${p.id}-${p.look ?? ''}`} className="flex snap-start"><OfferCard p={p} onNavigate={onNavigate} onAdded={(x, cents) => { beacon('add_to_cart', { productId: x.id, valueCents: cents }); pixelAddToCart(cents, x.id, x.title); }} /></div>)}
      </div>
    </motion.section>
  );
}

export function CartDrawer({ top, bottom, demo }: { top?: React.ReactNode; bottom?: React.ReactNode; /** editor preview: sample pieces when the cart is empty */ demo?: CartItem[] }) {
  const c = useCart();
  const { inst, freeShippingMinCents, offers } = useStore();
  const t = useThemeTexts().cart;
  const close = useCallback(() => c.setOpen(false), [c]);
  useLockScroll(c.open);
  useEscape(c.open, close);
  // prices, stock, promotions and coupon always come from the server; what is stored in the browser is only a copy
  const { pricing, warnings, couponError, loading, coupon, apply } = useCartPricing(c.open);
  const items = c.items.length ? c.items : demo ?? [];
  const subtotal = items.reduce((n, x) => n + x.priceCents * x.quantity, 0);
  const off = c.items.length && pricing ? Math.min(subtotal, pricing.goodsDiscountCents) : 0;
  const total = subtotal - off;
  const of = c.items.length ? pricing?.offers : undefined;
  const saved = off + items.reduce((n, x) => n + Math.max(0, (x.compareAtCents ?? 0) - x.priceCents) * x.quantity, 0);
  const i = inst(total);
  const freeShipping = freeShippingMinCents != null && subtotal >= freeShippingMinCents;
  return (
    <AnimatePresence>
      {c.open && (
        <>
          <motion.div key="ov" className="overlay" onClick={close} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }} />
          <motion.aside key="dr" className="drawer-cart" role="dialog" aria-modal="true" aria-label={t.title || 'Carrinho de Compras'} data-section-id="cart" data-section-label="Carrinho"
            initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ type: 'tween', duration: 0.34, ease: [0.32, 0.72, 0, 1] }}>
            <div className="dc-head"><span>{t.title}</span><button onClick={close} aria-label="Fechar carrinho"><CloseCircle /></button></div>
            <div className="dc-body">
              {warnings.length > 0 && <div className="alert-warn dc-warn" role="status"><Info /><span>{warnings.map(w => (/[.!]$/.test(w) ? w : w + '.')).join(' ')}</span></div>}
              {!items.length ? (
                <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}>
                  <div className="alert-info"><Info /><span>{t.emptyText}</span></div>
                  {t.emptyButton && <Link className="btn-pill" style={{ marginTop: 18, color: '#fff' }} href={t.emptyLink || '/produtos/'} onClick={close}>{t.emptyButton}</Link>}
                  <button className="link-more" onClick={close}>{t.continueLabel}</button>
                  {offers.recs && <div className="mt-7"><Suggestions productIds={[]} onNavigate={close} /></div>}
                </motion.div>
              ) : (
                <>
                  {(of?.bar || !!of?.promos.length || top) && (
                    <div className="mb-1 grid gap-2.5">
                      {top}
                      {of?.bar && <GoalBar bar={of.bar} />}
                      {of?.promos.map(p => <PromoCard key={p.id} p={p} />)}
                    </div>
                  )}
                  <AnimatePresence initial={false}>
                    {items.map((it, idx) => (
                      <motion.div key={it.variantId} layout initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0, transition: { delay: 0.08 + idx * 0.04 } }}
                        exit={{ opacity: 0, x: 40, height: 0, paddingTop: 0, paddingBottom: 0, transition: { duration: 0.25 } }} className="ci" style={{ overflow: 'hidden' }}>
                        <Link href={`/produtos/${it.handle}/`} className="im" onClick={close}>
                          {it.imageUrl && <Image src={it.imageUrl} alt={it.title} fill sizes="76px" />}
                        </Link>
                        <div>
                          <Link className="n" href={`/produtos/${it.handle}/`} onClick={close}>{it.title}</Link>
                          <div className="v">{it.variantTitle}</div>
                          <div className="qty-s">
                            <button aria-label="Diminuir" disabled={it.quantity <= 1} onClick={() => c.setQty(it.variantId, it.quantity - 1)}>−</button>
                            <motion.span key={it.quantity} initial={{ scale: 1.3 }} animate={{ scale: 1 }}>{it.quantity}</motion.span>
                            <button aria-label="Aumentar" disabled={it.quantity >= it.maxStock} onClick={() => c.setQty(it.variantId, it.quantity + 1)}>+</button>
                          </div>
                          {it.quantity >= it.maxStock && <div className="max">{it.maxStock === 1 ? "Última unidade!" : "Máximo em estoque"}</div>}
                        </div>
                        <div>
                          <div className="p">{it.compareAtCents && <s>{brl(it.compareAtCents * it.quantity)}</s>}{brl(it.priceCents * it.quantity)}</div>
                          <button className="rm" onClick={() => c.remove(it.variantId)} aria-label={`Remover ${it.title}`}><Trash /></button>
                        </div>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                  {offers.recs && c.items.length > 0 && <div className="mt-6"><Suggestions productIds={c.items.map(x => x.productId)} variantIds={c.items.map(x => x.variantId)} onNavigate={close} /></div>}
                  {bottom && <div className="mt-5 grid gap-2.5">{bottom}</div>}
                  <div className="dc-foot">
                    {offers.couponInCart && <div className="mb-3"><CouponField applied={coupon} label={pricing?.coupon?.label ?? null} error={couponError} loading={loading && !!coupon} onApply={apply} onRemove={() => c.setCoupon(null)} /></div>}
                    <div className="dc-row"><span>{freeShipping ? 'Subtotal:' : 'Subtotal (sem frete):'}</span><b>{brl(subtotal)}</b></div>
                    {of && <DiscountRows offers={of} />}
                    {freeShipping && <div className="dc-row"><span>Frete:</span><b>Grátis</b></div>}
                    <div className="dc-row total" style={{ opacity: loading ? 0.6 : 1, transition: 'opacity .2s' }}><span>Total:</span><b>{brl(total)}</b></div>
                    {t.showInstallments !== false && <div className="dc-inst">{i && <>Ou até <b>{i.n}x</b> de <b>{brl(i.eachCents)}</b> sem juros</>}</div>}
                    {t.showSavings !== false && saved >= 100 && <div className="mb-3"><Savings cents={saved} /></div>}
                    {t.note && <p className="dc-note">{t.note}</p>}
                    <Link className="btn-pill" href="/checkout/" onClick={close} style={t.checkoutColor ? { background: t.checkoutColor } : undefined}>{t.checkoutLabel}</Link>
                    <button className="link-more" onClick={close}>{t.continueLabel}</button>
                  </div>
                </>
              )}
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
