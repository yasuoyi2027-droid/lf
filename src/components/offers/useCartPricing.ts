'use client';
// Server prices for the cart drawer: re-checked when it opens and after every change of pieces or coupon.
import { useCallback, useEffect, useRef, useState } from 'react';
import { cart, useCart, type CartItem } from '@/lib/cart/store';
import type { ClientPricing } from '@/lib/checkout/create-order';
import { celebrateEarned } from './Confetti';

export function sameLines(a: CartItem[], b: CartItem[]) {
  return a.length === b.length && a.every((x, i) => {
    const y = b[i];
    return y && x.variantId === y.variantId && x.quantity === y.quantity && x.priceCents === y.priceCents && x.maxStock === y.maxStock && x.compareAtCents === y.compareAtCents;
  });
}

export function useCartPricing(active: boolean) {
  const { items, coupon } = useCart();
  const [pricing, setPricing] = useState<ClientPricing | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const req = useRef(0);
  const key = items.map(i => `${i.variantId}:${i.quantity}:${i.priceCents}`).join(',') + '|' + (coupon ?? '');

  const run = useCallback(async () => {
    const now = cart.get();
    if (!now.items.length) { req.current++; setPricing(null); setWarnings([]); setLoading(false); return; }
    const id = ++req.current;
    setLoading(true);
    try {
      const r = await fetch('/api/checkout/validate-cart/', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ items: now.items.map(x => ({ variantId: x.variantId, quantity: x.quantity, priceCents: x.priceCents })), couponCode: now.coupon }),
      });
      if (!r.ok) return;
      const p = (await r.json()) as ClientPricing;
      if (id !== req.current) return;
      setPricing(p);
      if (p.warnings.length) setWarnings(p.warnings);
      if (now.coupon && !p.coupon) { setCouponError(p.couponError ?? 'Cupom inválido'); cart.setCoupon(null); }
      if (!sameLines(cart.get().items, p.lines)) cart.replace(p.lines);
      celebrateEarned(p.offers.earned, p.offers.confetti);
    } catch { /* offline: the drawer keeps the prices it has */ } finally { if (id === req.current) setLoading(false); }
  }, []);

  useEffect(() => {
    if (!active) { setWarnings([]); setCouponError(null); return; }
    const t = setTimeout(run, 180);
    return () => clearTimeout(t);
  }, [active, key, run]);

  const apply = useCallback((code: string) => { setCouponError(null); cart.setCoupon(code); }, []);
  return { pricing, warnings, couponError, loading, coupon, apply };
}
