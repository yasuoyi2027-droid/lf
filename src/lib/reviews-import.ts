// Reads pasted or CSV reviews (supplier, Shopee, Loox/Judge.me exports). Pure: the admin shows the preview before saving.
export type ImportedReview = { rating: number; name: string; title: string | null; body: string; date: string | null; photoUrls: string[]; productRef: string | null };
export type ImportResult = { rows: ImportedReview[]; skipped: { line: number; why: string }[]; hasProduct: boolean; error?: string };

/** CSV/TSV with quotes; the separator is the one that appears most in the header. */
export function parseTable(text: string): string[][] {
  const src = text.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  const head = src.split('\n', 1)[0];
  const sep = ['\t', ';', ','].map(s => [s, head.split(s).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const rows: string[][] = [];
  let row: string[] = [], cell = '', q = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (q) { if (c === '"') { if (src[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"' && !cell.trim()) { q = true; cell = ''; }
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.map(r => r.map(x => x.trim())).filter(r => r.some(Boolean));
}

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const COLS: Record<'rating' | 'body' | 'name' | 'title' | 'date' | 'photos' | 'product', RegExp> = {
  rating: /^(nota|notas|estrelas?|rating|review rating|stars?|score|avaliacao nota)$/,
  body: /^(comentarios?|texto|body|review|review body|review content|content|avaliacao|mensagem|descricao|comment|review text)$/,
  name: /^(nome|cliente|autora?|name|author|reviewer|reviewer name|nickname|usuario|user|comprador|username)$/,
  title: /^(titulo|title|review title)$/,
  date: /^(data|date|created at|review date|criado em)$/,
  photos: /^(fotos?|imagens?|photos?|photo url|picture urls?|images?|image url|review images?)$/,
  product: /^(produto|product|product handle|handle|product title|link do produto|product url)$/,
};

const toRating = (s: string): number | null => {
  const stars = (s.match(/[★⭐]/g) ?? []).length;
  const n = stars || Number(/\d+([.,]\d+)?/.exec(s)?.[0].replace(',', '.'));
  return n >= 1 && n <= 5 ? Math.round(n) : null;
};
/** 31/12/2026, 2026-12-31 … → ISO. Future dates and nonsense are dropped. */
const toDate = (s: string): string | null => {
  const br = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/.exec(s), iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  const [y, m, d] = br ? [br[3], br[2], br[1]] : iso ? [iso[1], iso[2], iso[3]] : [];
  if (!y) return null;
  const t = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d), 15));
  return t.getUTCMonth() === Number(m) - 1 && t.getTime() <= Date.now() && Number(y) >= 2005 ? t.toISOString() : null;
};
/** First name only: the customer of the supplier did not agree to have the full name here. "m****a" stays as it is. */
export const shortName = (s: string) => { const [a, b] = s.replace(/\S+@\S+/g, '').trim().split(/\s+/); return a ? (b && /^\p{L}/u.test(b) ? `${a} ${b[0].toUpperCase()}.` : a).slice(0, 40) : 'Cliente'; };

export function parseReviews(text: string): ImportResult {
  const table = parseTable(text);
  const none = (error: string): ImportResult => ({ rows: [], skipped: [], hasProduct: false, error });
  if (table.length < 2) return none('Cole a tabela com o título das colunas na primeira linha.');
  const head = table[0].map(fold);
  const col = Object.fromEntries((Object.keys(COLS) as (keyof typeof COLS)[]).map(k => [k, head.findIndex(h => COLS[k].test(h))])) as Record<keyof typeof COLS, number>;
  if (col.rating < 0 || col.body < 0) return none(`Não achamos a coluna ${col.rating < 0 ? '“nota”' : '“comentário”'}. A primeira linha precisa ter os títulos: nota, comentário, nome, data.`);
  const rows: ImportedReview[] = [], skipped: ImportResult['skipped'] = [];
  const seen = new Set<string>();
  table.slice(1).forEach((r, i) => {
    const at = (k: keyof typeof COLS) => (col[k] >= 0 ? r[col[k]] ?? '' : '');
    const rating = toRating(at('rating')), body = at('body').replace(/<[^>]+>/g, ' ').replace(/[ \t]+/g, ' ').trim().slice(0, 3000);
    if (!rating) return skipped.push({ line: i + 2, why: 'sem nota de 1 a 5' });
    if (body.length < 2) return skipped.push({ line: i + 2, why: 'sem comentário' });
    const key = `${at('product')}|${fold(at('name'))}|${fold(body)}`;
    if (seen.has(key)) return skipped.push({ line: i + 2, why: 'repetida' });
    seen.add(key);
    rows.push({ rating, name: shortName(at('name')), title: at('title').slice(0, 120) || null, body, date: toDate(at('date')), productRef: at('product') || null,
      photoUrls: at('photos').split(/[\s,|]+/).filter(u => /^https:\/\/\S+$/.test(u)).slice(0, 4) });
  });
  return { rows, skipped, hasProduct: col.product >= 0 };
}
