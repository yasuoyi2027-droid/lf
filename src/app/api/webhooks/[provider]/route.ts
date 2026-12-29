import { sql } from 'drizzle-orm';
import { db, schema } from '@/lib/db';
import { GATEWAYS, isGatewayId, PaymentError } from '@/lib/payments';
import { applyRemotePayment } from '@/lib/payments/apply';
import { rateLimit, ipKey } from '@/lib/rate-limit';

// Payment webhooks for every gateway: /api/webhooks/<mercadopago|appmax|paradisepag|atomicfypag|ironpay|beehive>/ (trailing slash: the site
// uses trailingSlash: true). Flow: verify signature -> parse -> idempotency (webhook_events) -> RE-FETCH the payment from
// the gateway API with our credentials (the body is never trusted) -> apply to the order (amount checked).
export const maxDuration = 30;

export async function POST(req: Request, ctx: { params: Promise<{ provider: string }> }) {
  const { provider } = await ctx.params;
  if (!isGatewayId(provider) || provider === 'simulated') return Response.json({ error: 'unknown provider' }, { status: 404 });
  const gateway = GATEWAYS[provider];
  // generous per-IP cap (gateways send bursts from few IPs): stops someone hammering the re-fetch with made-up ids
  if (!(await rateLimit(`webhook:${provider}:${await ipKey()}`, 300, 60))) return Response.json({ error: 'rate limited' }, { status: 429 });
  // no credentials: nothing can be re-fetched, so do not store or retry anything (a 5xx would make the gateway retry for days)
  if (!(await gateway.configured())) {
    console.warn(`[webhook:${provider}] aviso recebido, mas ${gateway.name} não está configurado (Admin > Integrações)`);
    return Response.json({ error: 'gateway not configured' }, { status: 404 });
  }
  const url = new URL(req.url);
  const rawBody = await req.text();
  let body: unknown = null;
  try { body = rawBody ? JSON.parse(rawBody) : null; } catch {
    try { body = Object.fromEntries(new URLSearchParams(rawBody)); } catch { body = null; }
  }
  const input = { url, headers: req.headers, rawBody, body };

  if (!(await gateway.verifyWebhook(input))) return Response.json({ error: 'invalid signature' }, { status: 401 });
  const ev = gateway.parseWebhook(input);
  if (!ev.relevant || !ev.paymentId) return Response.json({ ok: true, ignored: ev.type });

  // Idempotency (webhook_events): by the gateway's notification id when it has one (Mercado Pago x-request-id);
  // otherwise by the re-fetched payment state, so a postback that arrives before the gateway API reflects the change
  // is not "used up". Only ids are stored (webhook bodies may carry personal data).
  let rowId: number | undefined;
  const claim = async (eventId: string): Promise<'new' | 'duplicate'> => {
    const id = eventId.slice(0, 300);
    const inserted = await db.insert(schema.webhookEvents).values({ provider, eventId: id, payload: { type: ev.type, paymentId: ev.paymentId } })
      .onConflictDoNothing().returning({ id: schema.webhookEvents.id });
    rowId = inserted[0]?.id;
    if (rowId) return 'new';
    const [prev] = await db.execute<{ id: number; processed_at: Date | null }>(sql`select id, processed_at from webhook_events where provider = ${provider} and event_id = ${id}`);
    if (prev?.processed_at) return 'duplicate';
    rowId = prev?.id;
    return 'new';
  };
  if (ev.eventId && (await claim(ev.eventId)) === 'duplicate') return Response.json({ ok: true, duplicate: true });

  try {
    let result: { orderId: number | null; result: string };
    try {
      const remote = await gateway.getPayment(ev.paymentId);
      if (!ev.eventId && (await claim(`state:${remote.id}:${remote.status}:${remote.statusDetail ?? ''}:${remote.amountCents}`)) === 'duplicate') {
        return Response.json({ ok: true, duplicate: true });
      }
      result = await applyRemotePayment(provider, remote);
    } catch (e) {
      // unknown payment at the gateway (e.g. the panel's "test" notification): acknowledge, nothing to do
      if (e instanceof PaymentError && e.status === 404) result = { orderId: null, result: 'pagamento não encontrado no gateway' };
      else throw e;
    }
    if (rowId) await db.execute(sql`update webhook_events set processed_at = now(), error = null where id = ${rowId}`);
    return Response.json({ ok: true, ...result });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error(`[webhook:${provider}]`, ev.paymentId, msg);
    if (rowId) await db.execute(sql`update webhook_events set error = ${msg.slice(0, 1000)} where id = ${rowId}`);
    return Response.json({ error: 'processing failed' }, { status: 500 }); // the gateway retries
  }
}
