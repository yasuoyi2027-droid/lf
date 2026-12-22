import { NextResponse } from 'next/server';
import { z } from 'zod';
import { track } from '@/lib/analytics';
import { BrowserEventSchema, handleBrowserEvent, trackingCookieOptions } from '@/lib/tracking/checkout';
import { rateLimit, ipKey } from '@/lib/rate-limit';

// Client beacon: navigator.sendBeacon('/api/t', JSON.stringify({ type: 'page_view', path })).
// Only browser-side events are accepted here; begin_checkout and purchase are recorded on the server.
// Optional `pixel`: the same event for the conversion APIs (Meta/TikTok/Google), with the event_id the browser pixel used.
const Body = z.object({
  type: z.enum(['page_view', 'product_view', 'add_to_cart']),
  path: z.string().max(500).optional(),
  productId: z.number().int().positive().optional(),
  valueCents: z.number().int().nonnegative().max(10_000_000).optional(),
  pixel: BrowserEventSchema.optional(),
});

export async function POST(req: Request) {
  // beacons: 120 per minute per IP (a real visitor sends a handful); above that, silently ignored
  if (!(await rateLimit(`beacon:${await ipKey()}`, 120, 60))) return new Response(null, { status: 204 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return new Response(null, { status: 400 });
  await track(parsed.data.type, parsed.data);
  const res = new NextResponse(null, { status: 204 });
  if (parsed.data.pixel) {
    const r = await handleBrowserEvent(req, parsed.data.pixel).catch(() => null);
    for (const c of r?.setCookies ?? []) res.cookies.set(c.name, c.value, trackingCookieOptions(req));
  }
  return res;
}
