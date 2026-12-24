import { NextResponse, type NextRequest } from 'next/server';
import { ipBlock, isProbe, isSearchBot, shield, type Kind } from '@/lib/shield';
import { hiddenFromSearch } from '@/lib/search-visibility';
import { PREVIEW_COOKIE, adminCookieName, adminHost, hostOnly, storeHost } from '@/lib/admin-host';

// 0) Shield: refuses floods, robots looking for holes and oversized bodies before anything reaches the database.
// 1) Admin on its own host (ADMIN_HOST): /admin is 404 on the store host; the admin host only serves /admin (+ the
//    editor preview of store pages, which needs the admin session AND the preview cookie, both host-only).
// 2) Cheap gate for /admin: no session cookie -> login page (?next= keeps where the person was going).
//    The real check (DB session + 2FA) happens in requireAdmin().
// 3) Content-Security-Policy with a fresh nonce per page request (no 'unsafe-inline' scripts).
// 4) Anonymous session + first-touch UTM cookies for the conversion report (see src/lib/analytics.ts).

const isDev = process.env.NODE_ENV !== 'production';
const PUBLIC_ACTION_MAX_BYTES = 1024 * 1024; // server actions outside /admin (checkout, reviews, contact): 1 MB

const API_MAX_BYTES = 256 * 1024; // the biggest honest request (checkout, chat) has a few KB
const WEBHOOK_MAX_BYTES = 1024 * 1024;
const HEAVY = /^\/(admin\/login|api\/checkout\/(create|pay|upsell|contact)|conta|trocar)(\/|$)/;

// same rule as clientIp(): on Vercel x-real-ip is set by the edge and cannot be forged
const callerIp = (h: Headers) => ipBlock(((process.env.VERCEL && h.get('x-real-ip')) || h.get('x-forwarded-for')?.split(',')[0] || 'unknown').trim());
const refuse = (status: number, text: string, extra: Record<string, string> = {}) =>
  new NextResponse(text, { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', ...extra } });

const notFound = () => new NextResponse('Not Found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });

function csp(nonce: string): string {
  return [
    "default-src 'self'",
    // 'strict-dynamic': scripts loaded by our (nonce-carrying) scripts are trusted (pixels, Mercado Pago/Appmax SDKs).
    // The host list is only a fallback for old browsers that ignore 'strict-dynamic'.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ''} https://sdk.mercadopago.com https://*.mercadopago.com https://*.mlstatic.com https://connect.facebook.net https://www.googletagmanager.com https://*.googletagmanager.com https://googleads.g.doubleclick.net https://www.googleadservices.com https://analytics.tiktok.com https://cdn.utmify.com.br https://scripts.appmax.com.br`,
    "script-src-attr 'none'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' data: blob: https:",
    "connect-src 'self' https://vercel.com https://*.public.blob.vercel-storage.com https://*.mercadopago.com https://*.mercadolibre.com https://*.mlstatic.com https://viacep.com.br https://www.google-analytics.com https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com https://*.doubleclick.net https://www.google.com https://www.googleadservices.com https://*.facebook.com https://*.tiktok.com https://*.tiktokw.us https://*.appmax.com.br https://*.utmify.com.br",
    "frame-src 'self' https://www.facebook.com https://*.doubleclick.net https://www.googletagmanager.com https://*.mercadopago.com https://*.mercadolibre.com https://www.youtube.com https://www.youtube-nocookie.com https://player.vimeo.com https://*.appmax.com.br",
    "media-src 'self' blob: https://*.public.blob.vercel-storage.com", // product videos
    "object-src 'none'",
    "base-uri 'self'",
    // the Meta pixel posts an event as a form (into a hidden frame) when it does not fit in an address: product pages always do
    "form-action 'self' https://www.facebook.com",
    "frame-ancestors 'self'", // the admin shows store pages in a same-origin preview iframe
  ].join('; ');
}

export async function proxy(req: NextRequest) {
  const { pathname, searchParams } = req.nextUrl;
  const isAdminPath = pathname === '/admin' || pathname.startsWith('/admin/');
  const isApi = pathname.startsWith('/api/') || pathname === '/api';
  const cookieName = adminCookieName();
  const hasAdminCookie = !!req.cookies.get(cookieName);

  /* ---------- 0) shield ---------- */
  const write = req.method !== 'GET' && req.method !== 'HEAD';
  const probe = isProbe(pathname);
  const dest = req.headers.get('sec-fetch-dest'); // Next hides its prefetch headers from the proxy; the browser still says this one
  const kind: Kind = !write ? (dest && dest !== 'document' ? 'data' : 'page') : HEAVY.test(pathname) ? 'heavy' : 'write';
  const v = shield(callerIp(req.headers), kind, probe ? 20 : 1);
  if (!v.ok) return refuse(429, 'Muitos acessos seguidos. Espere um pouquinho e tente de novo.', { 'retry-after': String(v.retryAfter) });
  if (probe) return notFound();
  // hidden store: for search engines the pages do not exist (they read nothing, and a 404 is never listed)
  if (!write && !isApi && isSearchBot(req.headers.get('user-agent')) && await hiddenFromSearch()) {
    const r = notFound();
    r.headers.set('x-robots-tag', 'noindex, nofollow');
    return r;
  }
  if (write && isApi) {
    const max = pathname.startsWith('/api/webhooks/') ? WEBHOOK_MAX_BYTES : API_MAX_BYTES;
    if (Number(req.headers.get('content-length') || 0) > max) return refuse(413, 'Payload Too Large');
  }

  /* ---------- 1) host split ---------- */
  const aHost = adminHost();
  if (aHost) {
    const host = hostOnly(req.headers.get('host'));
    const onAdminHost = host === hostOnly(aHost);
    if (!onAdminHost) {
      // the admin (pages, actions, its API) does not exist on the store host
      if (isAdminPath || pathname.startsWith('/api/admin')) return notFound();
    } else if (!isAdminPath && !isApi) {
      // editor preview: store pages are served here only with the admin session + preview cookies (both host-only)
      const preview = hasAdminCookie && !!req.cookies.get(PREVIEW_COOKIE);
      if (!preview) {
        const sHost = storeHost();
        const url = sHost ? new URL(pathname + req.nextUrl.search, `https://${sHost}`) : new URL('/admin/', req.url);
        return NextResponse.redirect(url);
      }
    }
  }

  /* ---------- 2) admin gate ---------- */
  if (isAdminPath && !pathname.startsWith('/admin/login') && !hasAdminCookie) {
    const next = pathname + req.nextUrl.search;
    const q = pathname !== '/admin/' && pathname !== '/admin' && req.method === 'GET' && next.length <= 500 ? `?next=${encodeURIComponent(next)}` : '';
    // same host the person is on (the admin host)
    const host = req.headers.get('host');
    const base = host ? `${req.nextUrl.protocol}//${host}` : req.url;
    return NextResponse.redirect(new URL(`/admin/login/${q}`, base), { status: 307, headers: { 'Cache-Control': 'no-store' } });
  }

  // public server actions: refuse oversized bodies early (the 10 MB limit exists only for admin uploads)
  if (req.method === 'POST' && !isAdminPath && req.headers.get('next-action')) {
    const len = Number(req.headers.get('content-length') || 0);
    if (len > PUBLIC_ACTION_MAX_BYTES) return new NextResponse('Payload Too Large', { status: 413 });
  }

  /* ---------- 3) CSP nonce (pages only; API responses are JSON) ---------- */
  const requestHeaders = new Headers(req.headers);
  let policy: string | null = null;
  if (!isApi) {
    const nonce = btoa(crypto.randomUUID());
    policy = csp(nonce);
    requestHeaders.set('x-nonce', nonce);
    requestHeaders.set('Content-Security-Policy', policy);
  }
  if (isAdminPath) requestHeaders.set('x-lf-path', pathname + req.nextUrl.search);
  else requestHeaders.delete('x-lf-path');

  const res = NextResponse.next({ request: { headers: requestHeaders } });
  if (policy) res.headers.set('Content-Security-Policy', policy);
  // order/review links carry a secret token: never leak it in the Referer to pixels, CDNs or other sites
  if (pathname.startsWith('/pedido/') || pathname.startsWith('/avaliar/') || pathname.startsWith('/carrinho/') || pathname.startsWith('/trocar/')) res.headers.set('Referrer-Policy', 'no-referrer');

  /* ---------- 4) analytics cookies (store pages only, never on the admin host) ---------- */
  if (!isAdminPath && !isApi && !(aHost && hostOnly(req.headers.get('host')) === hostOnly(aHost))) {
    const secure = req.nextUrl.protocol === 'https:';
    if (!req.cookies.get('lf_sid')) {
      res.cookies.set('lf_sid', crypto.randomUUID(), { maxAge: 60 * 60 * 24 * 365, httpOnly: true, sameSite: 'lax', secure, path: '/' });
    }
    const utm = {
      source: searchParams.get('utm_source') ?? undefined, medium: searchParams.get('utm_medium') ?? undefined,
      campaign: searchParams.get('utm_campaign') ?? undefined, content: searchParams.get('utm_content') ?? undefined,
      term: searchParams.get('utm_term') ?? undefined,
      // UTMify / ad-platform params
      src: searchParams.get('src') ?? undefined, sck: searchParams.get('sck') ?? undefined,
      fbclid: searchParams.get('fbclid') ?? undefined, gclid: searchParams.get('gclid') ?? undefined, ttclid: searchParams.get('ttclid') ?? undefined,
    };
    const ref = req.headers.get('referer');
    const external = ref && !ref.startsWith(req.nextUrl.origin) ? ref : undefined;
    // first touch: only set when absent; a new utm_source overrides (new campaign click)
    if (utm.source || utm.src || utm.sck || utm.fbclid || utm.gclid || utm.ttclid || (!req.cookies.get('lf_utm') && external)) {
      const { fbclid, gclid, ttclid } = utm;
      let refHost: string | undefined;
      try { refHost = external ? new URL(external).hostname : undefined; } catch { refHost = undefined; }
      const value = { ...utm, source: utm.source ?? (fbclid ? 'facebook' : gclid ? 'google' : ttclid ? 'tiktok' : refHost), referrer: external?.slice(0, 500) };
      res.cookies.set('lf_utm', JSON.stringify(value), { maxAge: 60 * 60 * 24 * 30, httpOnly: true, sameSite: 'lax', secure, path: '/' });
    }
  }
  return res;
}

export const config = {
  // static files are excluded; prefetches still get a nonce (harmless) so the RSC payload matches the page
  matcher: ['/((?!_next/|products/|banners/|brand/|payment/|rte/|uploads/|favicon|robots.txt|sitemap.xml).*)'],
};
