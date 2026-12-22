'use client';
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';

/** Tells the panel this page is on screen ("pessoas online"). Stops by itself when the tab is hidden or closed. */
export function Presence() {
  const path = usePathname();
  useEffect(() => {
    const ping = () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const body = JSON.stringify({ path });
        if (navigator.sendBeacon?.('/api/online/', new Blob([body], { type: 'application/json' }))) return;
        fetch('/api/online/', { method: 'POST', body, keepalive: true, headers: { 'content-type': 'application/json' } }).catch(() => {});
      } catch { /* never disturbs the page */ }
    };
    ping();
    const t = setInterval(ping, 30_000);
    document.addEventListener('visibilitychange', ping);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', ping); };
  }, [path]);
  return null;
}
