'use client';
// People online, shared by the top bar and the Início card: one request every 10 s however many places show it.
import Link from 'next/link';
import { useSyncExternalStore } from 'react';
import type { Online } from '@/lib/presence-types';
import { fmtInt } from '@/lib/admin/format';
import { cx } from './ui/basic';

let state: Online | null = null;
let timer: ReturnType<typeof setInterval> | undefined;
const subs = new Set<() => void>();

async function load() {
  if (document.visibilityState !== 'visible') return;
  try {
    const r = await fetch('/admin/online-dados/', { cache: 'no-store' });
    if (!r.ok) return;
    state = (await r.json()) as Online;
    subs.forEach(f => f());
  } catch { /* offline: keeps the last number */ }
}
function subscribe(f: () => void) {
  subs.add(f);
  if (subs.size === 1) { load(); timer = setInterval(load, 10_000); document.addEventListener('visibilitychange', load); }
  return () => {
    subs.delete(f);
    if (!subs.size) { clearInterval(timer); document.removeEventListener('visibilitychange', load); }
  };
}
export const useOnline = (): Online | null => useSyncExternalStore(subscribe, () => state, () => null);

export function LiveDot({ on }: { on: boolean }) {
  return (
    <span className="relative flex h-2 w-2 shrink-0" aria-hidden>
      {on && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60 motion-reduce:hidden" />}
      <span className={cx('relative inline-flex h-2 w-2 rounded-full', on ? 'bg-emerald-500' : 'bg-gray-400')} />
    </span>
  );
}

/** Always in the top bar of the panel. */
export function OnlinePill() {
  const o = useOnline();
  if (!o) return null;
  return (
    <Link href="/admin/" title="Pessoas com a loja aberta agora" aria-label={`Online agora: ${o.store} na loja, ${o.checkout} no checkout`}
      className="flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-white/10 px-2.5 text-[12px] font-medium tabular-nums text-white/90 transition hover:bg-white/20">
      <LiveDot on={o.store + o.checkout + o.order > 0} />
      <span><b className="font-semibold text-white">{fmtInt(o.store)}</b> <span className="hidden sm:inline">na </span>loja</span>
      <span className="text-white/30">|</span>
      <span><b className="font-semibold text-white">{fmtInt(o.checkout)}</b> <span className="hidden sm:inline">no </span>checkout</span>
    </Link>
  );
}
