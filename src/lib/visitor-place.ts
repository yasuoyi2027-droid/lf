import 'server-only';
// Where the visitor is, from the network address: Vercel fills these headers itself on every request (a visitor cannot
// forge them). Not stored anywhere. On the computer there are none, so the answer is null.
import { headers } from 'next/headers';

export async function visitorPlace(): Promise<{ city: string; uf: string } | null> {
  const h = await headers();
  if (h.get('x-vercel-ip-country') !== 'BR') return null;
  const uf = (h.get('x-vercel-ip-country-region') ?? '').toUpperCase();
  let city = '';
  try { city = decodeURIComponent(h.get('x-vercel-ip-city') ?? '').trim().slice(0, 60); } catch {}
  return city && /^[A-Z]{2}$/.test(uf) ? { city, uf } : null;
}
