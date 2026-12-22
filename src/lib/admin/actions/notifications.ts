'use server';
import { sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { adminAction } from '../action';

export type NotificationItem = {
  id: string; kind: 'order' | 'review' | 'message' | 'stock'; title: string; sub: string; href: string; at: string;
};

/** Feed for the top-bar bell: orders to ship, reviews to moderate, unread messages, low stock. */
export async function notificationsAction() {
  return adminAction(async () => {
    const [orders, reviews, messages, [low]] = await Promise.all([
      db.execute<{ id: number; number: number; name: string; total_cents: number; at: string }>(sql`
        select id, number, name, total_cents, coalesce(paid_at, created_at) as at from orders
        where status in ('paid','processing') order by coalesce(paid_at, created_at) desc limit 8`),
      db.execute<{ id: number; name: string; rating: number; title: string; at: string }>(sql`
        select r.id, r.name, r.rating, p.title, r.created_at as at from reviews r join products p on p.id = r.product_id
        where r.status = 'pending' order by r.created_at desc limit 5`),
      db.execute<{ id: number; name: string; message: string; at: string }>(sql`
        select id, name, message, created_at as at from contact_messages where not is_read order by created_at desc limit 5`),
      db.execute<{ n: number; out: number; at: string | null }>(sql`
        select count(*)::int as n, count(*) filter (where v.stock <= 0)::int as out, now() as at from product_variants v join products p on p.id = v.product_id
        where p.status = 'active' and v.track_stock and v.stock <= 2`),
    ]);
    const brl = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    const iso = (s: string | Date) => new Date(s).toISOString();
    const items: NotificationItem[] = [
      ...[...orders].map(o => ({ id: `o${o.id}`, kind: 'order' as const, title: `Pedido #${o.number} pago`, sub: `${o.name} · ${brl(Number(o.total_cents))} · pronto para enviar`, href: `/admin/pedidos/${o.id}/`, at: iso(o.at) })),
      ...[...reviews].map(r => ({ id: `r${r.id}`, kind: 'review' as const, title: `Nova avaliação ${'★'.repeat(Number(r.rating))}`, sub: `${r.name} em ${r.title}`, href: `/admin/avaliacoes/?id=${r.id}`, at: iso(r.at) })),
      ...[...messages].map(m => ({ id: `m${m.id}`, kind: 'message' as const, title: `Mensagem de ${m.name}`, sub: m.message.slice(0, 90), href: `/admin/mensagens/?id=${m.id}`, at: iso(m.at) })),
    ].sort((a, b) => b.at.localeCompare(a.at));
    if (low && Number(low.n) > 0) {
      items.push({ id: 'stock', kind: 'stock', title: `${low.n} variante${Number(low.n) > 1 ? 's' : ''} com estoque baixo`, sub: Number(low.out) ? `${low.out} esgotada${Number(low.out) > 1 ? 's' : ''}` : '2 unidades ou menos', href: '/admin/produtos/?estoque=baixo', at: '' });
    }
    return items;
  }, { revalidate: false });
}
