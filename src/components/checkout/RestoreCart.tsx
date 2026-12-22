'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { LoaderCircle, ShoppingBag } from 'lucide-react';
import { cart, type CartItem } from '@/lib/cart/store';

export function RestoreCart({ items }: { items: CartItem[] }) {
  const router = useRouter();
  const done = useRef(false);
  useEffect(() => {
    if (done.current || !items.length) return;
    done.current = true;
    // keeps what is already in the cart of this browser and adds the saved products that are missing
    const now = cart.get().items;
    cart.replace([...items, ...now.filter(x => !items.some(i => i.variantId === x.variantId))]);
    router.replace('/checkout/');
  }, [items, router]);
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
