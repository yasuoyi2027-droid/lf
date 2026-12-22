'use client';
// Texts from the theme (Personalizar loja) that client components need: buy button and cart drawer.
import { createContext, useContext } from 'react';
import { TEMPLATES } from '@/lib/theme/schema';

export type ThemeTexts = {
  buyLabel: string;
  cart: { title: string; emptyText: string; note: string; checkoutLabel: string; checkoutColor: string; continueLabel: string; emptyButton: string; emptyLink: string; showInstallments: boolean; showSavings: boolean };
  /** product page and quick view */
  product: { showPromos: boolean; note: string; sizeGuideLabel: string; /** sanitized on the server; empty = turned off */ sizeGuide: string };
  /** product card of every shelf */
  card: { buy: boolean; buyLabel: string; installments: boolean; promos: boolean };
};

const d = TEMPLATES.cart.defaults as ThemeTexts['cart'];
const DEFAULTS: ThemeTexts = { buyLabel: 'Comprar', cart: d, product: { showPromos: true, note: '', sizeGuideLabel: '', sizeGuide: '' }, card: { buy: true, buyLabel: 'Comprar', installments: true, promos: true } };
const C = createContext<ThemeTexts>(DEFAULTS);

export function ThemeTextsProvider({ value, children }: { value: ThemeTexts; children: React.ReactNode }) {
  return <C.Provider value={value}>{children}</C.Provider>;
}

export const useThemeTexts = () => useContext(C);
