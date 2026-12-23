// Reads the descriptions in the supplier's usual model ("- TECIDO …", "- CONTÉM …", "VESTE DO 36 AO 42", size table) and turns
// them into a clean sheet for the product page. Display only: the text saved in the admin never changes.
// Anything else (a text written by hand, lists, links, videos) returns null and is shown exactly as it was written.
import { parseSizeTable, plainText, type SizeTable } from './sizes';

export type PieceDetails = {
  fabric: string; has: string[]; hasNot: string[]; fits: string; model: string;
  table: SizeTable | null; image: string | null;
  /** lines that are not in the model: always shown */ other: string[];
};

// greetings, titles of what is already organized, and the contact line (the page has its own "Fale com a gente")
const SKIP = [
  /^o+i+\b.*tudo bem\W*$/i, /^vamos para mais uma pe[çc]a/i, /^esperamos que gostem\W*(seguem as informa[çc][õo]es da pe[çc]a\W*)?$/i, /^seguem as informa[çc][õo]es da pe[çc]a\W*$/i,
  /^tecido e detalhes\W*$/i, /^tabela de medidas\W*$/i, /^lembrando que as medidas/i, /^caso (houver|tenha)( alguma)? d[úu]vidas?\b/i, /^gostaram\?/i, /^at[ée] a pr[óo]xima/i,
];
const cap = (s: string) => s.charAt(0).toLocaleUpperCase('pt-BR') + s.slice(1);
/** "CREPE ALFAIATARIA" → "Crepe alfaiataria" */
const sentence = (s: string) => cap(s.trim().toLocaleLowerCase('pt-BR')).replace(/\bp\.?u\b\.?/i, 'P.U.').replace(/\balça regul/i, 'alças regul').replace(/^a/, 'A');
const items = (s: string) => s.split(/[,;]/).flatMap(x => { const two = /^\s*(\S+)\s+e\s+(\S+)\s*$/i.exec(x); return two ? [two[1], two[2]] : [x]; }).map(x => x.replace(/[.\s]+$/, '').trim()).filter(Boolean).map(sentence);

export function parseDescription(html: string): PieceDetails | null {
  if (!html || /<(ul|ol|li|a|iframe|h[1-6]|blockquote|figure|pre)\b/i.test(html)) return null;
  const tables = html.match(/<table[\s\S]*?<\/table>/gi) ?? [], images = html.match(/<img\b[^>]*>/gi) ?? [];
  const table = parseSizeTable(html);
  if (tables.length > 1 || images.length > 1 || (tables.length === 1 && !table)) return null;
  const src = images.length ? /\bsrc="([^"]+)"/i.exec(images[0] ?? '')?.[1] ?? '' : '';
  if (images.length && !/^(\/(?!\/)|https:\/\/)/.test(src)) return null;
  const d: PieceDetails = { fabric: '', has: [], hasNot: [], fits: '', model: '', table, image: src || null, other: [] };
  const lines = html.replace(/<table[\s\S]*?<\/table>/gi, '<br>').replace(/<img\b[^>]*>/gi, '').split(/<br\s*\/?>|<\/p>|<\/div>/i).map(plainText).filter(Boolean);
  for (const raw of lines) {
    const l = raw.replace(/^[-–•*\s]+/, '').replace(/[*\s]+$/, '');
    if (!l || SKIP.some(r => r.test(l))) continue;
    let m: RegExpExecArray | null;
    if ((m = /^tecido:?\s+(.+)$/i.exec(l)) && !d.fabric) d.fabric = sentence(m[1].replace(/\.$/, ''));
    else if ((m = /^n[ãa]o\s+cont[ée]m:?\s+(.+)$/i.exec(l))) d.hasNot.push(...items(m[1]));
    else if ((m = /^cont[ée]m:?\s+(.+)$/i.exec(l))) d.has.push(...items(m[1]));
    else if ((m = /^mod(?:el|le)o\s+\w+\s+tamanho\s*:?\s*(.{0,12})$/i.exec(l))) d.model = m[1].replace(/\W+$/, '').toUpperCase();
    else if (/^veste d[oe] /i.test(l) && !d.fits) d.fits = cap(l.replace(/^veste\s+/i, '').replace(/\.$/, '').toLowerCase().replace(/ e do /g, ', do ').replace(/\b(pp|p|m|g|gg|xg)\b/g, s => s.toUpperCase()));
    else if (/^(\S+ veste \S+\s*-?\s*){2,}$/i.test(l) && !d.fits) d.fits = l.split(/\s+-\s+/).map(x => x.replace(/\s+veste\s+/i, ' ')).join(' · ');
    else d.other.push(raw);
  }
  return d.fabric || d.has.length ? d : null;
}

/** One sentence for the link preview (WhatsApp, Instagram) and the ad platforms. */
export function summary(d: PieceDetails, title: string): string {
  const list = d.has.map(x => x.toLocaleLowerCase('pt-BR'));
  const has = list.length > 1 ? `${list.slice(0, -1).join(', ')} e ${list[list.length - 1]}` : list[0];
  const parts = [d.fabric && `tecido ${d.fabric.toLocaleLowerCase('pt-BR').replace(/p\.u\./, 'P.U.')}`, has && `com ${has}`].filter(Boolean).join(', ');
  return `${title}: ${parts}.${/^Do /.test(d.fits) ? ` Veste d${d.fits.slice(1)}.` : ''}`;
}
