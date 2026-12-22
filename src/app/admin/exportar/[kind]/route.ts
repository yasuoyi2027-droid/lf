import { desc } from 'drizzle-orm';
import { db, schema } from '@/lib/db';
import { logSecurity } from '@/lib/security-log';
import { guardRoute } from '@/lib/admin/http';
import { centsCsv, csvResponse, toCsv } from '@/lib/admin/csv';
import { exportOrders, type OrderFilters } from '@/lib/admin/queries/orders';
import { exportCustomers } from '@/lib/admin/queries/customers';
import { ORDER_STATUS, PAYMENT_METHOD, PAYMENT_STATUS, fmtDateTime } from '@/lib/admin/format';
import { exportCustomerData } from '@/lib/privacy';

export const dynamic = 'force-dynamic';

// Downloads with customers' personal data: OWNER ONLY (staff can still see single orders/customers in the panel).
// Lives under /admin so it only exists on the admin host (ADMIN_HOST). Session + 2FA are checked on every request.
export async function GET(req: Request, { params }: { params: Promise<{ kind: string }> }) {
  const guard = await guardRoute(req, { owner: true });
  if (guard instanceof Response) return guard;
  const { kind } = await params;
  const what = { pedidos: 'Planilha de pedidos', clientes: 'Planilha de clientes', newsletter: 'E-mails da newsletter', cliente: 'Dados de uma cliente' }[kind];
  if (what) await logSecurity('export', { userId: guard.id, who: guard.name, detail: what });
  const stamp = new Date().toISOString().slice(0, 10);

  if (kind === 'pedidos') {
    const sp = Object.fromEntries(new URL(req.url).searchParams) as OrderFilters;
    const rows = await exportOrders(sp);
    return csvResponse(`pedidos-${stamp}.csv`, toCsv(
      ['Pedido', 'Data', 'Status', 'Pagamento', 'Forma', 'Cliente', 'E-mail', 'Telefone', 'Itens', 'Subtotal', 'Desconto', 'Frete', 'Total', 'Cupom', 'Envio', 'Rastreio', 'Cidade', 'UF', 'CEP', 'Origem', 'Mídia', 'Campanha'],
      rows.map(r => [
        r.number, fmtDateTime(r.createdAt), ORDER_STATUS[r.status]?.label, PAYMENT_STATUS[r.paymentStatus]?.label, PAYMENT_METHOD[r.paymentMethod],
        r.name, r.email, r.phone, r.items, centsCsv(r.subtotalCents), centsCsv(r.discountCents), centsCsv(r.shippingCents), centsCsv(r.totalCents),
        r.couponCode, r.shipping ? `${r.shipping.carrier} ${r.shipping.name}` : '', r.trackingCode, r.address?.city, r.address?.state, r.address?.cep,
        r.utm?.source, r.utm?.medium, r.utm?.campaign,
      ]),
    ));
  }

  if (kind === 'clientes') {
    const rows = await exportCustomers(new URL(req.url).searchParams.get('segmento') ?? undefined);
    return csvResponse(`clientes-${stamp}.csv`, toCsv(
      ['Nome', 'E-mail', 'Telefone', 'Pedidos pagos', 'Total gasto', 'Último pedido', 'Aceita marketing'],
      rows.map(r => [r.name, r.email, r.phone, r.orders, centsCsv(r.spent), r.last_order ? fmtDateTime(r.last_order) : '', r.marketing ? 'sim' : 'não']),
    ));
  }

  if (kind === 'newsletter') {
    const rows = await db.select().from(schema.newsletterSubscribers).orderBy(desc(schema.newsletterSubscribers.createdAt));
    return csvResponse(`newsletter-${stamp}.csv`, toCsv(['E-mail', 'Origem', 'Data'], rows.map(r => [r.email, r.source, fmtDateTime(r.createdAt)])));
  }

  // LGPD: everything about one customer (her own data request), JSON
  if (kind === 'cliente') {
    const email = (new URL(req.url).searchParams.get('email') ?? '').trim().toLowerCase();
    if (!email || email.length > 200 || !email.includes('@')) return Response.json({ error: 'E-mail inválido.' }, { status: 400 });
    const data = await exportCustomerData(email);
    const safe = email.replace(/[^a-z0-9@._-]/g, '_');
    return new Response(JSON.stringify(data, null, 2), {
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': `attachment; filename="dados-${safe}-${stamp}.json"`, 'Cache-Control': 'no-store' },
    });
  }

  return Response.json({ error: 'Tipo inválido.' }, { status: 404 });
}
