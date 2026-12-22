// Money helpers. All amounts are integer cents (BRL).

/** "R$129,90" — same format as the original store (no space after R$). */
export function brl(cents: number): string {
  return 'R$' + (cents / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** Interest-free installments: up to `max`, each at least `minCents` (original store: 6x, min R$ 40). */
export function installments(cents: number, max = 6, minCents = 4000): { n: number; eachCents: number } | null {
  const n = Math.min(max, Math.floor(cents / minCents));
  return n >= 2 ? { n, eachCents: Math.round(cents / n) } : null;
}

export function discountPercent(priceCents: number, compareAtCents: number | null | undefined): number {
  if (!compareAtCents || compareAtCents <= priceCents) return 0;
  return Math.round(100 - (priceCents * 100) / compareAtCents);
}

/** Parses "129,90" / "129.90" / "R$ 1.299,90" into cents. Returns null when invalid. */
export function parseBRL(input: string): number | null {
  const s = String(input).replace(/[^\d,.-]/g, '');
  if (!s) return null;
  const normalized = s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s;
  const n = Number(normalized);
  return Number.isFinite(n) ? Math.round(n * 100) : null;
}
