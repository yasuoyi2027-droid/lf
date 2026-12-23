// Shared by the proxy (src/proxy.ts) and the auth code. No server-only imports here.
//
// ADMIN_HOST (e.g. admin.minhaloja.com.br) and STORE_HOST (e.g. minhaloja.com.br): when ADMIN_HOST is set the admin
// only answers on that host and the store host returns 404 for /admin. Unset (local dev): everything on one host.
const clean = (h: string | undefined) => (h || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');

export const adminHost = () => clean(process.env.ADMIN_HOST);
export const storeHost = () => clean(process.env.STORE_HOST) || clean(process.env.NEXT_PUBLIC_SITE_URL);

/**
 * Marks the editor preview (set by /admin/editor/preview/). Alone it shows nothing: the draft also needs a valid admin session.
 * Our own cookie instead of Next's Draft Mode, which only matters for cached pages (these never are) and depends on the hosting.
 */
export const PREVIEW_COOKIE = 'lf_preview';

/** Host header without the port, lower-case. */
export const hostOnly = (h: string | null | undefined) => (h || '').trim().toLowerCase().replace(/:\d+$/, '');

/**
 * Admin session cookie. With a dedicated admin host in production it uses the __Host- prefix: the browser then
 * guarantees Secure, Path=/ and NO Domain attribute (the cookie can never be sent to, or set by, the store host).
 */
export const adminCookieName = () => (adminHost() && process.env.NODE_ENV === 'production' ? '__Host-lf_admin' : 'lf_admin');
