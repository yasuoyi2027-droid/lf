// Shared by the browser (pixel.ts) and the server (CAPI). Pages whose URL carries a secret (order status, review link)
// must never reach Meta/TikTok/Google as event_source_url / page_location / referrer.
const SECRET_PATH = /^\/(pedido|avaliar|carrinho|trocar)\/[^/]+/;
const SECRET_PARAM = /^(token|t|key|code|codigo|email|e-mail|cpf|phone|telefone)$/i;

/** Address the ad platforms see for a Purchase, in the browser and in the server copy: the order page without its token. */
export const PURCHASE_PATHS = { pix: '/compra/pix-gerado/', paid: '/compra/aprovada/' } as const;

export const isSecretPath = (pathname: string) => SECRET_PATH.test(pathname);

/** Returns a URL safe to send to ad platforms: token pages become the checkout URL; secret query params are removed. */
export function scrubUrl(u: string | null | undefined): string | undefined {
  if (!u) return undefined;
  let url: URL;
  try { url = new URL(u); } catch { return undefined; }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return undefined;
  url.hash = '';
  url.username = ''; url.password = '';
  if (SECRET_PATH.test(url.pathname)) return `${url.origin}/checkout/`;
  for (const k of [...url.searchParams.keys()]) if (SECRET_PARAM.test(k)) url.searchParams.delete(k);
  return url.toString().slice(0, 500);
}
