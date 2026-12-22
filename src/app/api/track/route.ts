import { NextResponse } from 'next/server';
import { BrowserEventSchema, handleBrowserEvent, trackingCookieOptions } from '@/lib/tracking/checkout';
import { rateLimit, ipKey } from '@/lib/rate-limit';

// Browser -> server copy of a pixel event (InitiateCheckout, AddPaymentInfo, AddToCart…) with the SAME event_id,
// so Meta/TikTok deduplicate. Sent only when the visitor accepted cookies (checked on the server, cookie lf_consent).
export async function POST(req: Request) {
  if (!(await rateLimit(`beacon:${await ipKey()}`, 120, 60))) return new Response(null, { status: 204 });
  const parsed = BrowserEventSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return new Response(null, { status: 400 });
  const r = await handleBrowserEvent(req, parsed.data).catch(e => { console.error('[tracking] /api/track', e); return null; });
  const res = new NextResponse(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
  for (const c of r?.setCookies ?? []) res.cookies.set(c.name, c.value, trackingCookieOptions(req));
  return res;
}
