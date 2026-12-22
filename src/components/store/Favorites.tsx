'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { favorites, markSeen, seenIds, useFavorites } from '@/lib/favorites';
import type { CardProduct } from '@/lib/catalog';
import { ProductCarousel } from './HomeBits';
import { ProductCard } from './ProductCard';

export function HeartIc({ on = false, s = 20, c = 'currentColor' }: { on?: boolean; s?: number; c?: string }) {
  return <svg width={s} height={s} viewBox="0 0 24 24" fill={on ? c : 'none'} stroke={c} strokeWidth={s > 26 ? 1.1 : 1.7} strokeLinejoin="round" aria-hidden><path d="M12 20.5S3.2 15.4 3.2 9.2A4.7 4.7 0 0112 6.9a4.7 4.7 0 018.8 2.3c0 6.2-8.8 11.3-8.8 11.3z" /></svg>;
}

/** Heart over a card ("card") or beside the product name ("page"). */
export function FavoriteButton({ id, title, variant = 'card' }: { id: number; title: string; variant?: 'card' | 'page' }) {
  const on = useFavorites().includes(id);
  return (
    <button type="button" className={'fav ' + variant + (on ? ' on' : '')} aria-pressed={on} aria-label={on ? `Tirar ${title} dos favoritos` : `Guardar ${title} nos favoritos`} onClick={() => favorites.toggle(id)}>
      <motion.span key={String(on)} initial={{ scale: on ? 0.6 : 1 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 14 }}><HeartIc on={on} s={variant === 'card' ? 18 : 22} /></motion.span>
    </button>
  );
}

async function loadCards(ids: number[]): Promise<CardProduct[]> {
  if (!ids.length) return [];
  const r = await fetch(`/api/store/cards/?ids=${ids.join(',')}`);
  return r.ok ? ((await r.json()) as { items: CardProduct[] }).items : [];
}

/** "Vistos por último". With `productId` the current piece is recorded and left out of the list. */
export function RecentlyViewed({ productId, title = 'Vistos por último' }: { productId?: number; title?: string }) {
  const [items, setItems] = useState<CardProduct[]>([]);
  useEffect(() => {
    let alive = true;
    const ids = seenIds().filter(x => x !== productId).slice(0, 12);
    if (productId) markSeen(productId);
    loadCards(ids).then(l => { if (alive) setItems(l); }).catch(() => {});
    return () => { alive = false; };
  }, [productId]);
  return items.length ? <ProductCarousel title={title} products={items} dark /> : null;
}

export function FavoritesList() {
  const ids = useFavorites();
  const [state, setState] = useState<{ items: CardProduct[]; ready: boolean; error: boolean }>({ items: [], ready: false, error: false });
  // loads once with what is saved; hearts taken away later only filter the list
  const key = ids.filter(id => !state.items.some(p => p.id === id)).join(',');
  useEffect(() => {
    if (!key && favorites.get().length) return;
    let alive = true;
    loadCards(favorites.get()).then(items => { if (alive) setState({ items, ready: true, error: false }); }).catch(() => { if (alive) setState(s => ({ ...s, ready: true, error: true })); });
    return () => { alive = false; };
  }, [key]);
  const shown = state.items.filter(p => ids.includes(p.id));
  if (!state.ready) return <div style={{ display: 'grid', placeItems: 'center', minHeight: 260 }}><span className="spinner" /></div>;
  if (state.error) return <p className="fav-empty">Não conseguimos carregar agora. Atualize a página.</p>;
  if (!shown.length) return (
    <div className="fav-empty">
      <HeartIc s={54} c="var(--pink)" />
      <h2>Nenhum favorito ainda</h2>
      <p>Toque no coração das peças que você gostar. Elas ficam guardadas aqui.</p>
      <Link className="btn-pill" href="/produtos/">Ver as peças</Link>
    </div>
  );
  return (
    <div className="pgrid fav-grid">
      <AnimatePresence initial={false}>
        {shown.map((p, i) => <motion.div key={p.id} layout exit={{ opacity: 0, scale: 0.9 }}><ProductCard p={p} index={i} aboveFold={i < 4} /></motion.div>)}
      </AnimatePresence>
    </div>
  );
}
