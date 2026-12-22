'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { usePathname } from 'next/navigation';
import { MotionConfig } from 'motion/react';
import { cart } from '@/lib/cart/store';
import { installments } from '@/lib/money';

export type StoreConfig = { maxInstallments: number; minInstallmentCents: number; pixDiscountPercent: number; storeName: string; whatsapp: string; freeShippingMinCents: number | null;
  /** live chat on: "Atendimento" opens it */
  chat: boolean;
  offers: { couponInCart: boolean; recs: boolean };
  /** active promotions, for the labels on cards and product pages (productIds null = every product) */
  promos: { id: number; label: string; href: string; productIds: number[] | null }[];
};
type Ctx = StoreConfig & {
  inst: (cents: number) => { n: number; eachCents: number } | null;
  quickView: string | null;
  promoOf: (productId: number) => StoreConfig['promos'];
  openQuickView: (handle: string) => void;
  closeQuickView: () => void;
};
const C = createContext<Ctx | null>(null);

export function StoreProvider({ config, children }: { config: StoreConfig; children: React.ReactNode }) {
  const [quickView, setQV] = useState<string | null>(null);
  const openQuickView = useCallback((h: string) => setQV(h), []);
  const closeQuickView = useCallback(() => setQV(null), []);
  // any navigation (e.g. "Ver mais detalhes" inside the quick view, back button) closes the overlays
  const pathname = usePathname();
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) { setLastPath(pathname); setQV(null); }
  useEffect(() => { if (cart.get().open) cart.setOpen(false); }, [pathname]);
  const value = useMemo<Ctx>(() => ({
    ...config, quickView, openQuickView, closeQuickView,
    promoOf: id => config.promos.filter(p => !p.productIds || p.productIds.includes(id)),
    inst: (cents: number) => installments(cents, config.maxInstallments, config.minInstallmentCents),
  }), [config, quickView, openQuickView, closeQuickView]);
  return <C.Provider value={value}><MotionConfig reducedMotion="user">{children}</MotionConfig></C.Provider>;
}

export function useStore() {
  const v = useContext(C);
  if (!v) throw new Error('useStore outside StoreProvider');
  return v;
}
