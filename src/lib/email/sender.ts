// "De:" of every e-mail. The admin field takes "Nome <email>", only an address or only a name: Resend refuses a name without
// an address (that alone stopped every e-mail on 2026-12-23), so whatever is missing is filled in here.
export function senderOf(typed: string | null | undefined, storeName: string, siteUrl: string): string {
  const v = (typed ?? '').trim();
  const address = v.match(/[^\s<>"',;]+@[^\s<>"',;]+\.[^\s<>"',;]+/)?.[0] ?? null;
  const name = v.replace(address ?? '', '').replace(/[<>"',;:@()[\]\\]/g, ' ').replace(/\s+/g, ' ').trim() || storeName;
  let host = '';
  try { host = new URL(siteUrl).hostname.replace(/^www\./, ''); } catch { /* keep the test sender */ }
  const own = host.includes('.') && !host.endsWith('.vercel.app') && !/^[\d.]+$/.test(host);
  return `${name} <${address ?? (own ? `pedidos@${host}` : 'onboarding@resend.dev')}>`;
}
