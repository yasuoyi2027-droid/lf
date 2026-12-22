import { ipBlock } from '@/lib/shield';
import { z } from 'zod';
import { chatSettings, customerSend, customerState, customerTyping, startChat } from '@/lib/chat';
import { MAX_MESSAGE } from '@/lib/chat/types';
import { sameOrigin } from '@/lib/admin/http';
import { clientIp, rateLimit, ipKey } from '@/lib/rate-limit';

// Live chat, customer side. GET = news since the last message; POST = start, send, typing.
const noStore = { headers: { 'Cache-Control': 'no-store' } };
const err = (error: string, status = 400) => Response.json({ ok: false, error }, { status, ...noStore });

export async function GET(req: Request) {
  if (!(await chatSettings()).enabled) return err('off', 404);
  const q = new URL(req.url).searchParams;
  const after = Number(q.get('after') ?? 0);
  // a chat open for an hour asks ~900 times
  if (!(await rateLimit(`chat-get:${await ipKey()}`, 400, 600))) return err('Muitas tentativas.', 429);
  return Response.json(await customerState({ after: Number.isInteger(after) && after > 0 ? after : 0, open: q.get('open') === '1', page: q.get('page') ?? undefined }), noStore);
}

const text = z.string().trim().min(1, 'Escreva sua mensagem.').max(MAX_MESSAGE, 'Mensagem muito grande.');
const Body = z.discriminatedUnion('do', [
  z.object({ do: z.literal('start'), name: z.string().trim().min(2, 'Escreva seu nome.').max(80), contact: z.string().max(200), message: text, page: z.string().max(300).optional(), website: z.string().max(200).optional() }),
  z.object({ do: z.literal('send'), message: text }),
  z.object({ do: z.literal('typing') }),
]);

export async function POST(req: Request) {
  if (!sameOrigin(req)) return err('Origem inválida.', 403);
  if (!(await chatSettings()).enabled) return err('O atendimento está desligado agora.', 404);
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return err(p.error.issues[0]?.message ?? 'Confira os dados.');
  const ip = await clientIp();
  const b = p.data;
  if (b.do === 'typing') { if (await rateLimit(`chat-typing:${ipBlock(ip)}`, 60, 60)) await customerTyping(); return Response.json({ ok: true }, noStore); }
  if (b.do === 'start') {
    if (b.website) return Response.json({ ok: true }, noStore); // honeypot
    if (!(await rateLimit(`chat-start:${ipBlock(ip)}`, 6, 3600))) return err('Muitas conversas abertas. Tente mais tarde.', 429);
    const r = await startChat(b);
    return r.ok ? Response.json(r, noStore) : err(r.error);
  }
  if (!(await rateLimit(`chat-send:${ipBlock(ip)}`, 30, 60))) return err('Você está escrevendo rápido demais. Espere um pouquinho.', 429);
  return (await customerSend(b.message)) ? Response.json({ ok: true }, noStore) : err('A conversa não foi encontrada.', 404);
}
