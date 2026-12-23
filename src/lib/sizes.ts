// Size table of a product, read from the table inside its description, and the "Qual é o meu tamanho?" suggestion.
// Pure (used on the server to read the table and in the browser to suggest).
export type SizeTable = { sizes: string[]; rows: { label: string; cells: string[] }[] };

// the imported descriptions write accents as entities (&ccedil; &Uacute;)
const MARK: Record<string, string> = { acute: '\u0301', grave: '\u0300', circ: '\u0302', tilde: '\u0303', uml: '\u0308', cedil: '\u0327' };
export const plainText = (h: string) => h.replace(/<[^>]+>/g, ' ').replace(/&([a-z])(acute|grave|circ|tilde|uml|cedil);/gi, (_, l: string, m: string) => (l + MARK[m.toLowerCase()]).normalize('NFC'))
  .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Math.min(Number(n), 0x10ffff))).replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/\s+/g, ' ').trim();
/** "Tam P/M", "TAM. gg", "ÚNICO" → "P/M", "GG", "U" */
export const sizeKey = (s: string) => {
  const v = s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/^TAM(ANHO)?\.?\s*/, '').replace(/\s+/g, '');
  return /^(U|UN|UNICO|PECAUNICA|TAMANHOUNICO)$/.test(v) ? 'U' : v;
};
const isSize = (s: string) => /^(U|PP|P|M|G|GG|XG|XGG|EG|EGG|G[1-5]|\d{2}|(PP|P|M|G|GG|\d{2})\/(P|M|G|GG|\d{2}))$/.test(sizeKey(s));

/** "Corset = 66cm Calça = 72cm" → "Corset 66 cm · Calça 72 cm" ("80m" is a typo for 80 cm in the imported tables). */
const tidy = (c: string) => c.replace(/(\d+(?:[.,]\d+)?)\s*c?m\b/gi, '$1 cm').replace(/\s*=\s*/g, ' ').replace(/ cm (?=\p{L})/gu, ' cm · ').trim();

export function parseSizeTable(html: string): SizeTable | null {
  for (const t of html.match(/<table[\s\S]*?<\/table>/gi) ?? []) {
    const rows = (t.match(/<tr[\s\S]*?<\/tr>/gi) ?? []).map(r => (r.match(/<t[dh][\s\S]*?<\/t[dh]>/gi) ?? []).map(plainText));
    const head = rows.find(r => r.filter(isSize).length > 0 && r.every((c, i) => i === 0 || !c || isSize(c)));
    if (!head) continue;
    const cols = head.map((c, i) => ({ c, i })).filter(x => isSize(x.c));
    const body = rows.slice(rows.indexOf(head) + 1).filter(r => r[0] && cols.some(x => r[x.i]))
      .map(r => ({ label: r[0], cells: cols.map(x => tidy(r[x.i] ?? '')) }));
    if (body.length) return { sizes: cols.map(x => (sizeKey(x.c) === 'U' ? 'Único' : sizeKey(x.c))), rows: body };
  }
  return null;
}

/* ---------------- suggestion ---------------- */

export const USUAL = ['34', '36', '38', '40', '42', '44', '46', '48'] as const;
export type Fit = 'tight' | 'normal' | 'loose';
export type MySize = { usual: string; fit: Fit; bust?: number; waist?: number; hip?: number };

// The conversion the supplier writes in the descriptions: P veste 36/38, M 40, G 42, GG 44.
const COVERS: Record<string, [number, number]> = { PP: [34, 34], P: [36, 38], M: [40, 40], G: [42, 42], GG: [44, 44], XG: [46, 46], EG: [46, 46], XGG: [48, 50], EGG: [48, 50], G1: [46, 48], G2: [50, 52], G3: [54, 56] };
export function covers(size: string): [number, number] | null {
  const k = sizeKey(size);
  if (k === 'U') return [36, 42];
  if (/^\d{2}$/.test(k)) return [Number(k), Number(k)];
  if (k.includes('/')) { const [a, b] = k.split('/').map(covers); return a && b ? [a[0], b[1]] : null; }
  return COVERS[k] ?? null;
}

/** Biggest measure of the garment for that size ("Corset 66 cm · Calça 72 cm" → the lower piece for the waist). */
function garment(t: SizeTable, label: RegExp, col: number): number | null {
  const n = [...(t.rows.find(r => label.test(r.label))?.cells[col] ?? '').matchAll(/(\d+(?:[.,]\d+)?) cm/g)].map(m => Number(m[1].replace(',', '.')));
  return n.length ? n[n.length - 1] : null;
}

export type Suggestion = { size: string | null; notes: string[] };

/** `sizes`: every size the piece is made in, smallest first. Always an indication, never a promise. */
export function suggestSize(sizes: string[], table: SizeTable | null, my: MySize): Suggestion {
  const list = sizes.map(s => ({ s, c: covers(s) })).filter((x): x is { s: string; c: [number, number] } => !!x.c).sort((a, b) => a.c[0] - b.c[0]);
  const n = Number(my.usual);
  let i = list.findIndex(x => n >= x.c[0] && n <= x.c[1]);
  if (i < 0) return { size: null, notes: [] };
  const only = list.length === 1;
  const notes: string[] = [];
  if (!only && my.fit === 'loose' && i < list.length - 1) { i++; notes.push('Um tamanho acima, para ficar soltinha.'); }
  if (!only && my.fit === 'tight' && i > 0 && n === list[i].c[0]) { i--; notes.push('Um tamanho abaixo, para ficar mais justa.'); }
  if (table) {
    const col = (k: number) => table.sizes.findIndex(s => sizeKey(s) === sizeKey(list[k].s));
    const over = (k: number) => ([['busto', /^busto/i, my.bust], ['cintura', /^cintura/i, my.waist], ['quadril', /^quadril/i, my.hip]] as const).flatMap(([name, re, mine]) => {
      const g = mine && col(k) >= 0 ? garment(table, re, col(k)) : null;
      return g != null && mine! > g + 2 ? [{ name, g, mine: mine! }] : [];
    });
    // the smallest size, from the usual one up, where the measures are missing the least
    const lack = (k: number) => over(k).reduce((t, o) => t + o.mine - o.g - 2, 0);
    let best = i;
    for (let k = i + 1; k < list.length; k++) if (lack(k) < lack(best)) best = k;
    if (best > i) { i = best; notes.push('Escolhemos um tamanho maior por causa das suas medidas.'); }
    for (const o of over(i)) notes.push(`A peça tem ${o.g} cm de ${o.name} e você tem ${o.mine} cm: pode ficar justa se o tecido não esticar.`);
  }
  return { size: list[i].s, notes };
}
