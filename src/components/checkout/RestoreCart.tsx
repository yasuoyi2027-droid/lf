'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { LoaderCircle, ShoppingBag } from 'lucide-react';
import { cart, type CartItem } from '@/lib/cart/store';

/** Coupon link of who did not pay: her data (never the CPF) and the coupon, read once by the checkout. */
export type BackInfo = { code: string; percent: number; from: string; cpfMasked: string | null; contact: { email: string; name: string; phone: string }; address: Record<string, string> };
export const BACK_KEY = 'lf_back_v1';

export function RestoreCart({ items, back }: { items: CartItem[]; back?: BackInfo }) {
  const router = useRouter();
  const done = useRef(false);
  useEffect(() => {
    if (done.current || !items.length) return;
    done.current = true;
    // keeps what is already in the cart of this browser and adds the saved products that are missing
    const now = cart.get().items;
    cart.replace([...items, ...now.filter(x => !items.some(i => i.variantId === x.variantId))]);
    if (back) {
      cart.setCoupon(back.code);
      try { sessionStorage.setItem(BACK_KEY, JSON.stringify(back)); } catch { /* she fills it in */ }
    }
    router.replace('/checkout/');
  }, [items, back, router]);
  if (items.length) return <div className="grid min-h-[50vh] place-items-center text-center"><p className="flex items-center gap-2 text-sm"><LoaderCircle className="size-5 animate-spin" /> Trazendo suas peças de volta…</p></div>;
  return (
    <div className="mx-auto grid min-h-[50vh] max-w-md place-items-center px-5 text-center">
      <div>
        <ShoppingBag className="mx-auto size-10 text-primary-dark" />
        <h1 className="mt-4 text-xl font-bold">Essas peças não estão mais no carrinho</h1>
        <p className="mt-2 text-sm text-muted">Elas podem ter esgotado ou o link venceu. Mas tem muita coisa linda te esperando.</p>
        <Link href="/produtos/" className="mt-6 inline-flex h-12 items-center rounded-full bg-primary-dark px-8 text-sm font-bold text-white">Ver produtos</Link>
      </div>
    </div>
  );
}
