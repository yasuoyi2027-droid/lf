import { eq } from 'drizzle-orm';
import { db, schema } from '@/lib/db';
import { ipKey, rateLimit } from '@/lib/rate-limit';
import { remindersOff, stopRecovery } from '@/lib/email/recovery';
import { esc } from '@/lib/email/templates';
import { getSettings } from '@/lib/settings';

// "Parar lembretes" of an unpaid Pix. The link only shows a button (mail scanners open links by themselves); the button and
// the one-click "cancel" of Gmail/Apple Mail are the POST.
export const maxDuration = 45;

async function find(req: Request) {
  const token = new URL(req.url).searchParams.get('token') ?? '';
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return null;
  const [o] = await db.select({ id: schema.orders.id, number: schema.orders.number }).from(schema.orders).where(eq(schema.orders.publicToken, token)).limit(1);
  return o ?? null;
}

async function page(title: string, text: string, form = false, status = 200) {
  const s = await getSettings();
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)}</title></head>
<body style="margin:0;background:#faf5f1;font-family:Montserrat,'Helvetica Neue',Arial,sans-serif;color:#2e1218;"><main style="max-width:420px;margin:12vh auto 0;padding:32px 24px;background:#fff;border-radius:20px;text-align:center;">
<p style="margin:0 0 16px;font-size:13px;font-weight:700;color:${esc(s.theme.primaryDark)};">${esc(s.store.name)}</p><h1 style="margin:0 0 12px;font-size:22px;">${esc(title)}</h1><p style="margin:0 0 20px;line-height:1.6;font-size:15px;">${esc(text)}</p>
${form ? `<form method="post"><button style="width:100%;height:48px;border:0;border-radius:24px;background:${esc(s.theme.primaryDark)};color:#fff;font:inherit;font-weight:700;font-size:15px;cursor:pointer;">Parar lembretes</button></form>` : '<a href="/" style="color:inherit;font-weight:600;">Ir para a loja</a>'}
</main></body></html>`;
  return new Response(html, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex' } });
}
const missing = () => page('Link inválido', 'Este link não existe mais.', false, 404);

export async function GET(req: Request) {
  const o = await find(req);
  if (!o) return missing();
  if (await remindersOff(o.id)) return page('Tudo certo', `Você não recebe mais lembretes do pedido #${o.number}.`);
  return page('Parar os lembretes?', `Você deixa de receber e-mails lembrando do pagamento do pedido #${o.number}.`, true);
}

export async function POST(req: Request) {
  if (!(await rateLimit(`stop-reminders:${await ipKey()}`, 20, 3600))) return page('Espere um pouco', 'Muitas tentativas seguidas. Tente de novo mais tarde.', false, 429);
  const o = await find(req);
  if (!o) return missing();
  if (!(await remindersOff(o.id))) {
    await db.insert(schema.orderEvents).values({ orderId: o.id, type: 'recovery', actor: 'cliente', message: 'A cliente pediu para não receber mais lembretes deste pedido', data: { kind: 'off' } });
    await stopRecovery(o.id);
  }
  return page('Pronto', `Você não recebe mais lembretes do pedido #${o.number}.`);
}
