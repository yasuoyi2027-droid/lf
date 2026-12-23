// Bulk editor of products: types and the pure math (screen and server share it).
export const BULK_MAX = 300;

export type BulkStatus = 'active' | 'draft' | 'archived';
export type BulkVariant = { id: number; title: string; priceCents: number | null; compareAtCents: number | null; stock: number; trackStock: boolean; sku: string | null };
export type BulkProduct = { id: number; title: string; status: BulkStatus; weightGrams: number | null; image: string | null; variants: BulkVariant[] };

export type BulkPayload = {
  products: { id: number; title?: string; status?: BulkStatus; weightGrams?: number | null }[];
  variants: { id: number; priceCents?: number; compareAtCents?: number | null; stock?: { from: number; to: number }; trackStock?: boolean; sku?: string | null }[];
};

/** Changes not saved yet, by product. Only what is different from the saved value. */
export type ProductEdit = { title?: string; status?: BulkStatus; weightGrams?: number | null; v?: Record<number, Partial<BulkVariant>> };
export type Edits = Record<number, ProductEdit>;

export type BulkOp =
  | { field: 'price'; how: 'set' | 'up' | 'down'; unit: 'pct' | 'brl'; amount: number; ending: number | null; strike: boolean }
  | { field: 'compare'; how: 'set' | 'above' | 'clear'; amount: number }
  | { field: 'stock'; how: 'set' | 'add' | 'sub'; amount: number }
  | { field: 'sell'; on: boolean }
  | { field: 'status'; status: BulkStatus }
  | { field: 'weight'; amount: number };

/** Closest price ending in the given cents (14.837 with 90 gives 14.890). */
export function withEnding(cents: number, ending: number | null): number {
  return ending == null ? cents : Math.max(ending || 100, Math.round((cents - ending) / 100) * 100 + ending);
}

/** What one operation changes in a variant. `amount` is cents for R$, percent for %, units for stock. */
export function opOnVariant(op: BulkOp, v: BulkVariant): Partial<BulkVariant> {
  if (op.field === 'price') {
    if (op.how === 'set') return { priceCents: op.amount };
    if (v.priceCents == null) return {};
    const sign = op.how === 'up' ? 1 : -1;
    const raw = op.unit === 'pct' ? Math.round((v.priceCents * (100 + sign * op.amount)) / 100) : v.priceCents + sign * op.amount;
    const price = withEnding(Math.max(0, raw), op.ending);
    return op.how === 'down' && op.strike && price < v.priceCents ? { priceCents: price, compareAtCents: v.priceCents } : { priceCents: price };
  }
  if (op.field === 'compare') {
    if (op.how === 'clear') return { compareAtCents: null };
    if (op.how === 'set') return { compareAtCents: op.amount || null };
    return v.priceCents == null ? {} : { compareAtCents: Math.round((v.priceCents * (100 + op.amount)) / 100) };
  }
  // who sells without stock is not counted, so there is nothing to change
  if (op.field === 'stock') return v.trackStock ? { stock: Math.min(1_000_000, Math.max(0, op.how === 'set' ? op.amount : v.stock + (op.how === 'add' ? op.amount : -op.amount))) } : {};
  if (op.field === 'sell') return { trackStock: !op.on };
  return {};
}

export const nowVariant = (v: BulkVariant, e?: ProductEdit): BulkVariant => (e?.v?.[v.id] ? { ...v, ...e.v[v.id] } : v);
export const nowProduct = (p: BulkProduct, e?: ProductEdit): BulkProduct =>
  e ? { ...p, title: e.title ?? p.title, status: e.status ?? p.status, weightGrams: e.weightGrams !== undefined ? e.weightGrams : p.weightGrams, variants: p.variants.map(v => nowVariant(v, e)) } : p;

/** Merges a change and forgets whatever went back to the saved value. */
export function editProduct(p: BulkProduct, e: ProductEdit | undefined, patch: Partial<Pick<BulkProduct, 'title' | 'status' | 'weightGrams'>>, perVariant?: (v: BulkVariant) => Partial<BulkVariant>): ProductEdit | undefined {
  const diff = <T extends object>(base: T, next: Partial<T>) => Object.fromEntries(Object.entries(next).filter(([k, x]) => x !== base[k as keyof T])) as Partial<T>;
  const { v: oldV, ...rest } = e ?? {};
  const out: ProductEdit = diff(p, { ...rest, ...patch }) as ProductEdit;
  const vs = Object.fromEntries(p.variants.map(v => [v.id, diff(v, { ...oldV?.[v.id], ...perVariant?.(nowVariant(v, e)) })] as const).filter(([, d]) => Object.keys(d).length));
  if (Object.keys(vs).length) out.v = vs;
  return Object.keys(out).length ? out : undefined;
}

export type Problem = 'price' | 'compare' | null;
/** Only changed prices are checked: an old mistake must not block another change. */
export function variantProblem(v: BulkVariant, changed?: Partial<BulkVariant>): Problem {
  if (!changed || !('priceCents' in changed || 'compareAtCents' in changed)) return null;
  if (!v.priceCents) return 'price';
  return v.compareAtCents && v.compareAtCents <= v.priceCents ? 'compare' : null;
}

/** The request to save, and the one that puts everything back. */
export function toPayload(products: BulkProduct[], edits: Edits): { save: BulkPayload; undo: BulkPayload } {
  const save: BulkPayload = { products: [], variants: [] }, undo: BulkPayload = { products: [], variants: [] };
  for (const p of products) {
    const e = edits[p.id];
    if (!e) continue;
    const { v: vs, ...own } = e;
    if (Object.keys(own).length) {
      save.products.push({ id: p.id, ...own });
      undo.products.push({ id: p.id, ...Object.fromEntries(Object.keys(own).map(k => [k, p[k as 'title']])) });
    }
    for (const v of p.variants) {
      const d = vs?.[v.id];
      if (!d) continue;
      const build = (x: Partial<BulkVariant>, from: BulkVariant) => {
        const { stock, priceCents, title: _t, id: _i, ...o } = x;
        return { id: v.id, ...o, ...(priceCents != null ? { priceCents } : {}), ...(stock !== undefined ? { stock: { from: from.stock, to: stock } } : {}) };
      };
      save.variants.push(build(d, v));
      undo.variants.push(build(Object.fromEntries(Object.keys(d).map(k => [k, v[k as 'id']])), { ...v, ...d }));
    }
  }
  return { save, undo };
}
