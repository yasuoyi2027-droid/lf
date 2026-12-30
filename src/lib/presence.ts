import 'server-only';
import { cookies, headers } from 'next/headers';
import { sql } from 'drizzle-orm';
import { db } from './db';
import { SID_COOKIE } from './analytics';
import type { Online } from './presence-types';

// "Pessoas online": the store and the checkout ping while the page is on screen (src/components/store/Presence.tsx).
// Someone who closes the page or switches apps leaves the count when the last ping gets old.
const WINDOW_SECONDS = 150;
/** Pages whose address carries a private code: only the first part is kept. */
const PRIVATE = new Set(['pedido', 'carrinho', 'avaliar', 'trocar', 'conta', 'rastreio', 'rastrear']);

export async function touchPresence(rawPath: string) {
  const sid = (await cookies()).get(SID_COOKIE)?.value;
  if (!sid || !/^[\w-]{16,64}$/.test(sid)) return;
  if (/bot|crawl|spider|preview|lighthouse|headless/i.test((await headers()).get('user-agent') || '')) return;
  const path = rawPath.split(/[?#]/)[0].slice(0, 200);
  const first = path.split('/')[1] ?? '';
  const area = first === 'checkout' ? 'checkout' : first === 'pedido' ? 'order' : 'store';
  await db.execute(sql`
    insert into presence (session_id, area, path, seen_at) values (${sid}, ${area}, ${PRIVATE.has(first) ? `/${first}/` : path}, now())
    on conflict (session_id) do update set area = excluded.area, path = excluded.path, seen_at = now()`);
}

export async function onlineNow(): Promise<Online> {
  const rows = await db.execute<{ area: string; path: string | null; n: number }>(sql`
    select area, path, count(*)::int as n from presence
    where seen_at > now() - make_interval(secs => ${WINDOW_SECONDS}) group by area, path order by n desc, path`);
  const sum = (area: string) => [...rows].filter(r => r.area === area).reduce((a, r) => a + Number(r.n), 0);
  return {
    store: sum('store'), checkout: sum('checkout'), order: sum('order'),
    pages: [...rows].filter(r => r.area === 'store' && r.path).slice(0, 2).map(r => ({ path: r.path!, n: Number(r.n) })),
  };
}
