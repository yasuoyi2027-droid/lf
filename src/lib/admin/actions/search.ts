'use server';
import { desc, ilike, or, sql, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, schema } from '@/lib/db';
import { adminAction } from '../action';

export type SearchHit = { kind: 'order' | 'product' | 'customer'; id: string; title: string; sub: string; href: string };

/** Quick search for the command palette (Ctrl/Cmd+K). */
export async function quickSearchAction(q: string) {
  return adminAction(async () => {
    const term = z.string().trim().max(80).parse(q);
    if (term.length < 2) return [] as SearchHit[];
    const like = `%${term.replace(/[%_\\]/g, '\\$&')}%`;
    const num = /^#?\d{1,9}$/.test(term) ? Number(term.replace('#', '')) : null;
    const [orders, products, customers] = await Promise.all([
      db.select({ id: schema.orders.id, number: schema.orders.number, name: schema.orders.name, email: schema.orders.email, total: schema.orders.totalCents, status: schema.orders.status })
        .from(schema.orders)
        .where(or(num != null ? eq(schema.orders.number, num) : undefined, ilike(schema.orders.name, like), ilike(schema.orders.email, like)))
        .orderBy(desc(schema.orders.createdAt)).limit(5),
      db.select({ id: schema.products.id, title: schema.products.title, handle: schema.products.handle, status: schema.products.status })
        .from(schema.products).where(or(ilike(schema.products.title, like), ilike(schema.products.handle, like))).orderBy(schema.products.position).limit(5),
      db.selectDistinctOn([sql`lower(${schema.orders.email})`], { email: sql<string>`lower(${schema.orders.email})`, name: schema.orders.name })
        .from(schema.orders).where(or(ilike(schema.orders.name, like), ilike(schema.orders.email, like))).orderBy(sql`lower(${schema.orders.email})`).limit(4),
    ]);
    const brl = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    const hits: SearchHit[] = [
      ...orders.map(o => ({ kind: 'order' as const, id: String(o.id), title: `Pedido #${o.number}`, sub: `${o.name} · ${brl(o.total)}`, href: `/admin/pedidos/${o.id}/` })),
      ...products.map(p => ({ kind: 'product' as const, id: String(p.id), title: p.title, sub: p.status === 'active' ? 'Produto ativo' : p.status === 'draft' ? 'Rascunho' : 'Arquivado', href: `/admin/produtos/${p.id}/` })),
      ...customers.map(c => ({ kind: 'customer' as const, id: c.email, title: c.name, sub: c.email, href: `/admin/clientes/${encodeURIComponent(c.email)}/` })),
    ];
    return hits;
  }, { revalidate: false });
}
