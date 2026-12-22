import 'server-only';
// Storefront render-time sanitizing uses the same sanitizer as the admin save (src/lib/sanitize.ts).
export { sanitizeHtml } from '@/lib/sanitize';

export function stripHtml(html: string): string {
  return html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&[a-z]+;/gi, m => ENT[m] ?? ' ').replace(/\s+/g, ' ').trim();
}
const ENT: Record<string, string> = {
  '&amp;': '&', '&quot;': '"', '&lt;': '<', '&gt;': '>', '&ccedil;': 'ç', '&atilde;': 'ã', '&otilde;': 'õ', '&aacute;': 'á', '&eacute;': 'é',
  '&iacute;': 'í', '&oacute;': 'ó', '&uacute;': 'ú', '&acirc;': 'â', '&ecirc;': 'ê', '&ocirc;': 'ô', '&agrave;': 'à', '&Ccedil;': 'Ç', '&Atilde;': 'Ã',
  '&Eacute;': 'É', '&Iacute;': 'Í', '&Oacute;': 'Ó', '&Uacute;': 'Ú', '&Aacute;': 'Á', '&Ecirc;': 'Ê', '&Otilde;': 'Õ',
};
