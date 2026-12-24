// The versions (print or color) of a piece, each one with its sizes. Pure: used by the screens and by the server.
import { compareSizes } from '@/lib/colors';
import type { OfferProduct } from './types';

type OV = OfferProduct['variants'][number];
export type Look = { name: string; photo: string | null; variants: { size: string; v: OV }[] };
const SIZE = /^((PP|P|M|G|GG|XG|XGG|EG|EGG|G\d|\d{2})(\/(P|M|G|GG|XG|\d{2}))?|[úu]nico)$/i;

/** "Tucano / G" → version "Tucano", size "G". Versions keep the order of the product, sizes go from small to big. */
export function looksOf(variants: OV[]): Look[] {
  const rows = variants.map(v => v.label.split(' / '));
  const at = rows[0]?.findIndex((_, i) => rows.every(r => SIZE.test(r[i] ?? ''))) ?? -1;
  const looks = new Map<string, Look>();
  variants.forEach((v, n) => {
    const name = rows[n].filter((_, i) => i !== at).join(' · ');
    const look = looks.get(name) ?? { name, photo: v.imageUrl, variants: [] };
    look.variants.push({ size: at >= 0 ? rows[n][at] : '', v });
    looks.set(name, look);
  });
  for (const l of looks.values()) l.variants.sort((a, b) => compareSizes(a.size, b.size));
  return [...looks.values()];
}
