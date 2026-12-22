'use client';
import { useEffect } from 'react';

let locks = 0;
/** Locks page scroll while an overlay (drawer, modal) is open. Ref-counted so stacked overlays work. */
export function useLockScroll(on: boolean) {
  useEffect(() => {
    if (!on) return;
    const el = document.documentElement;
    if (locks++ === 0) {
      const sw = window.innerWidth - el.clientWidth;
      el.style.overflow = 'hidden';
      if (sw > 0) el.style.paddingRight = sw + 'px';
    }
    return () => { if (--locks === 0) { el.style.overflow = ''; el.style.paddingRight = ''; } };
  }, [on]);
}

/** Calls fn on Escape while active. */
export function useEscape(on: boolean, fn: () => void) {
  useEffect(() => {
    if (!on) return;
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') fn(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [on, fn]);
}
