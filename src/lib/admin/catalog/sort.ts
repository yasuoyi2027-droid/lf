// Collection sort orders (client-safe). Values are the ones the storefront understands (src/lib/catalog.ts SORTS).
// "Manual" is stored as 'user' (the store's "Destaque" order, by product_collections.position).

export type CollectionSort =
  | 'user' | 'best-selling' | 'created-descending' | 'created-ascending'
  | 'price-ascending' | 'price-descending' | 'alpha-ascending' | 'alpha-descending';

export const COLLECTION_SORTS: { value: CollectionSort; label: string; description: string }[] = [
  { value: 'user', label: 'Manual', description: 'Você arrasta os produtos na ordem que quiser' },
  { value: 'best-selling', label: 'Mais vendidos', description: 'Os que mais saíram aparecem primeiro' },
  { value: 'created-descending', label: 'Mais novos', description: 'Lançamentos primeiro' },
  { value: 'created-ascending', label: 'Mais antigos', description: 'Os cadastrados primeiro' },
  { value: 'price-ascending', label: 'Menor preço', description: 'Do mais barato ao mais caro' },
  { value: 'price-descending', label: 'Maior preço', description: 'Do mais caro ao mais barato' },
  { value: 'alpha-ascending', label: 'Nome: A → Z', description: 'Ordem alfabética' },
  { value: 'alpha-descending', label: 'Nome: Z → A', description: 'Ordem alfabética invertida' },
];

/** Old admin saved "manual"; the store calls it "user". */
export function normalizeSort(s: string | null | undefined): CollectionSort {
  if (s === 'manual') return 'user';
  return COLLECTION_SORTS.some(o => o.value === s) ? (s as CollectionSort) : 'created-descending';
}

export type SortableProduct = { id: number; title: string; price: number | null; position: number; sold: number; stock?: number; untracked?: boolean };

/** The store sends sold-out products to the end of every listing. */
export const isSoldOut = (p: SortableProduct) => p.stock !== undefined && p.stock <= 0 && !p.untracked;

/** Same order the storefront uses (src/lib/catalog.ts sortCards + sold-out last). `list` must be in manual order. */
export function sortForStore<T extends SortableProduct>(list: T[], sort: CollectionSort): T[] {
  const sorted = sortOnly(list, sort);
  return [...sorted.filter(p => !isSoldOut(p)), ...sorted.filter(isSoldOut)];
}

function sortOnly<T extends SortableProduct>(list: T[], sort: CollectionSort): T[] {
  const out = [...list];
  const byPos = (a: T, b: T) => a.position - b.position || a.id - b.id;
  const price = (p: T) => p.price ?? 0;
  switch (sort) {
    case 'user': return out;
    case 'price-ascending': return out.sort((a, b) => price(a) - price(b) || byPos(a, b));
    case 'price-descending': return out.sort((a, b) => price(b) - price(a) || byPos(a, b));
    case 'alpha-ascending': return out.sort((a, b) => a.title.localeCompare(b.title, 'pt'));
    case 'alpha-descending': return out.sort((a, b) => b.title.localeCompare(a.title, 'pt'));
    case 'created-ascending': return out.sort((a, b) => byPos(b, a));
    case 'best-selling': return out.sort((a, b) => b.sold - a.sold || byPos(a, b));
    default: return out.sort(byPos);
  }
}
