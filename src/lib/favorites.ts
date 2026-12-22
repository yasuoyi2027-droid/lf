'use client';
// Favorites and "vistos por último" of this browser. Favorites also go to the account when the customer is logged in.
import { useSyncExternalStore } from 'react';

const FAV = 'lf_fav', SEEN = 'lf_seen', LOGGED = 'lf_logged';
const EMPTY: number[] = [];
let favs: number[] = EMPTY, loaded = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(l => l());
const ids = (raw: string | null): number[] => { try { const v: unknown = JSON.parse(raw || '[]'); return Array.isArray(v) ? v.filter((x): x is number => Number.isInteger(x) && x > 0) : []; } catch { return []; } };
const read = (k: string) => { try { return ids(localStorage.getItem(k)); } catch { return []; } };
const write = (k: string, v: number[]) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };

function load() {
  if (loaded || typeof window === 'undefined') return;
  loaded = true;
  favs = read(FAV);
  window.addEventListener('storage', e => { if (e.key === FAV) { favs = ids(e.newValue); emit(); } });
}
const logged = () => { try { return localStorage.getItem(LOGGED) === '1'; } catch { return false; } };
const push = (merge: boolean) => fetch('/api/store/favorites/', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: favs, merge }) });

export const favorites = {
  subscribe(l: () => void) { load(); listeners.add(l); return () => { listeners.delete(l); }; },
  get: () => { load(); return favs; },
  toggle(id: number) {
    load();
    favs = favs.includes(id) ? favs.filter(x => x !== id) : [id, ...favs].slice(0, 100);
    write(FAV, favs); emit();
    if (logged()) push(false).catch(() => {});
  },
  /** After login: joins this phone's favorites with the ones in the account. */
  async login() {
    load();
    try { localStorage.setItem(LOGGED, '1'); } catch { /* ignore */ }
    try {
      const r = await push(true);
      if (r.ok) { const d = (await r.json()) as { ids?: number[] }; if (d.ids) { favs = d.ids; write(FAV, favs); emit(); } }
    } catch { /* offline: stays local */ }
  },
  /** Shared phone: leaving the account also takes the list away from this browser. */
  logout() { load(); favs = EMPTY; write(FAV, []); try { localStorage.removeItem(LOGGED); } catch { /* ignore */ } emit(); },
};
export const useFavorites = () => useSyncExternalStore(favorites.subscribe, favorites.get, () => EMPTY);

export const seenIds = () => read(SEEN);
export const markSeen = (id: number) => write(SEEN, [id, ...read(SEEN).filter(x => x !== id)].slice(0, 13));
