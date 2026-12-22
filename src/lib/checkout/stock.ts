import 'server-only';
import { sql } from 'drizzle-orm';
import type { db } from '@/lib/db';

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type Executor = typeof db | Tx;

export class InsufficientStockError extends Error {
  constructor(public title: string) { super(`Estoque insuficiente para ${title}`); }
}

/**
 * Reserves stock atomically, one row at a time: UPDATE ... WHERE stock >= q. Throws InsufficientStockError
 * (the caller's transaction rolls everything back). Variants with track_stock=false are not decremented.
 */
export async function reserveStock(tx: Executor, lines: { variantId: number | null; quantity: number; title: string }[]): Promise<void> {
  // lock rows in a stable order to avoid deadlocks between concurrent checkouts
  const sorted = [...lines].filter(l => l.variantId != null).sort((a, b) => a.variantId! - b.variantId!);
  for (const l of sorted) {
    const rows = await tx.execute<{ id: number }>(sql`
      update product_variants set stock = case when track_stock then stock - ${l.quantity} else stock end
      where id = ${l.variantId} and (not track_stock or stock >= ${l.quantity})
      returning id`);
    if (!rows.length) throw new InsufficientStockError(l.title);
  }
}

/** Gives reserved stock back (only for variants that track stock). */
export async function releaseStock(tx: Executor, lines: { variantId: number | null; quantity: number }[]): Promise<void> {
  for (const l of lines) {
    if (l.variantId == null) continue;
    await tx.execute(sql`update product_variants set stock = stock + ${l.quantity} where id = ${l.variantId} and track_stock`);
  }
}
