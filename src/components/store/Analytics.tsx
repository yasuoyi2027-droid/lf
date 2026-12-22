'use client';
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { beacon } from './beacon';

/** Sends page_view on every client route change (first-party analytics + PageView for the ad pixels, browser and server). */
export function Analytics() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const last = useRef('');
  useEffect(() => {
    const path = pathname + (search ? '?' + search : '');
    if (last.current === path) return;
    last.current = path;
    beacon('page_view', { path });
  }, [pathname, search]);
  return null;
}
