'use client';
// Client cart, shared by the storefront (drawer, product page, quick view) and the checkout.
// Lives in localStorage; the server re-prices everything from the DB at checkout (never trust these prices).
import { useSyncExternalStore } from 'react';

export type CartItem = {
  variantId: number;
  productId: number;
  handle: string;
  title: string;
  variantTitle: string; // "Tam G / Creme"
  imageUrl: string | null;
  priceCents: number; // display only
  compareAtCents: number | null;
  quantity: number;
  maxStock: number; // display cap; re-checked on the server
};

type State = { items: CartItem[]; open: boolean; coupon: string | null };
const KEY = 'lf_cart_v1';
const COUPON_KEY = 'lf_coupon_v1';
const EMPTY: State = { items: [], open: false, coupon: null };
let state: State = EMPTY;
let loaded = false;
const listeners = new Set<() => void>();

function load() {
  if (loaded || typeof window === 'undefined') return;
  loaded = true;
  try { const raw = localStorage.getItem(KEY); state = { items: raw ? JSON.parse(raw) : [], open: false, coupon: localStorage.getItem(COUPON_KEY) || null }; } catch {}
  window.addEventListener('storage', e => { if (e.key === KEY) { try { state = { ...state, items: JSON.parse(e.newValue || '[]') }; emit(); } catch {} } });
}
function emit() { listeners.forEach(l => l()); }
function set(next: Partial<State>) {
  state = { ...state, ...next };
  if (next.items) try { localStorage.setItem(KEY, JSON.stringify(state.items)); } catch {}
  emit();
}

export const cart = {
  get: () => { load(); return state; },
  subscribe(l: () => void) { load(); listeners.add(l); return () => { listeners.delete(l); }; },
  /** Adds (or increments) and opens the drawer. Quantity is capped at maxStock. */
  add(item: Omit<CartItem, 'quantity'>, quantity = 1, openDrawer = true) {
    load();
    const items = [...state.items];
    const i = items.findIndex(x => x.variantId === item.variantId);
    if (i >= 0) items[i] = { ...items[i], ...item, quantity: Math.min(items[i].quantity + quantity, item.maxStock) };
    else items.unshift({ ...item, quantity: Math.min(quantity, item.maxStock) });
    set({ items, open: openDrawer ? true : state.open });
  },
  setQty(variantId: number, quantity: number) {
    set({ items: state.items.map(x => (x.variantId === variantId ? { ...x, quantity: Math.max(1, Math.min(quantity, x.maxStock)) } : x)) });
  },
  remove(variantId: number) { set({ items: state.items.filter(x => x.variantId !== variantId) }); },
  /** Replace items after the server re-validated them (prices/stock changed, item gone). */
  replace(items: CartItem[]) { set({ items }); },
  clear() { set({ items: [] }); cart.setCoupon(null); },
  /** Coupon typed in the drawer, at the checkout or on the thank-you page. The server decides if it is valid. */
  setCoupon(code: string | null) {
    load();
    const coupon = code?.trim().toUpperCase().slice(0, 40) || null;
    try { if (coupon) localStorage.setItem(COUPON_KEY, coupon); else localStorage.removeItem(COUPON_KEY); } catch {}
    if (coupon !== state.coupon) set({ coupon });
  },
  setOpen(open: boolean) { set({ open }); },
};

export function useCart() {
  const s = useSyncExternalStore(cart.subscribe, cart.get, () => EMPTY);
  const count = s.items.reduce((n, x) => n + x.quantity, 0);
  const subtotalCents = s.items.reduce((n, x) => n + x.priceCents * x.quantity, 0);
  return { ...s, count, subtotalCents, ...cart };
}
