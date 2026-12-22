// Public site URL helpers (emails, Mercado Pago notification_url, review links).
export function siteUrl(path = ''): string {
  const base = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/+$/, '');
  return base + path;
}

export function absoluteUrl(u: string | null | undefined): string {
  if (!u) return siteUrl('/');
  if (/^https?:\/\//i.test(u)) return u;
  return siteUrl(u.startsWith('/') ? u : '/' + u);
}

export const orderUrl = (publicToken: string) => siteUrl(`/pedido/${publicToken}/`);
export const reviewUrl = (publicToken: string) => siteUrl(`/avaliar/${publicToken}/`);
