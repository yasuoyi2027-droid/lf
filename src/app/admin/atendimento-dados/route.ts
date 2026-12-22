import { z } from 'zod';
import { assignChat, chatPulse, deleteChat, inbox, olderMessages, setAvailable, setChatStatus, storeSend, storeTyping, thread, touchAgent } from '@/lib/chat';
import { MAX_MESSAGE } from '@/lib/chat/types';
import { guardRoute } from '@/lib/admin/http';

// Live chat, attendant side. `pulse` runs in every admin tab: keeps "online" alive and counts who is waiting.
const noStore = { headers: { 'Cache-Control': 'no-store' } };

export async function GET(req: Request) {
  const user = await guardRoute(req, { support: true });
  if (user instanceof Response) return user;
  const q = new URL(req.url).searchParams;
  const n = (k: string) => { const v = Number(q.get(k)); return Number.isInteger(v) && v > 0 ? v : 0; };
  const me = await touchAgent(user.id);
  if (q.has('pulse')) return Response.json({ ...me, ...(await chatPulse()) }, noStore);
  if (n('before')) return Response.json(await olderMessages(n('c'), n('before')), noStore);
  const t = n('c') ? await thread(n('c'), n('after')) : null; // first: reading clears the unread count shown in the list
  return Response.json({ ...me, chats: await inbox(q.get('ver') === 'encerradas' ? 'closed' : 'open', (q.get('q') ?? '').trim().slice(0, 80)), thread: t }, noStore);
}

const id = z.number().int().positive();
const Body = z.discriminatedUnion('do', [
  z.object({ do: z.literal('send'), id, message: z.string().trim().max(MAX_MESSAGE), productId: id.nullable().default(null) }).refine(b => b.message || b.productId, 'Escreva a mensagem.'),
  z.object({ do: z.literal('typing'), id }),
  z.object({ do: z.literal('status'), id, status: z.enum(['open', 'closed']) }),
  z.object({ do: z.literal('assign'), id, to: z.uuid().nullable() }),
  z.object({ do: z.literal('delete'), id }),
  z.object({ do: z.literal('available'), on: z.boolean() }),
]);

export async function POST(req: Request) {
  const user = await guardRoute(req, { support: true, mutating: true });
  if (user instanceof Response) return user;
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return Response.json({ error: p.error.issues[0]?.message ?? 'Dados inválidos.' }, { status: 400 });
  const b = p.data;
  switch (b.do) {
    case 'send': if (!(await storeSend(user, b.id, b.message, b.productId))) return Response.json({ error: 'Essa conversa não existe mais.' }, { status: 404 }); break;
    case 'typing': await storeTyping(b.id); break;
    case 'status': await setChatStatus(user, b.id, b.status); break;
    case 'assign': await assignChat(b.id, b.to); break;
    case 'delete': if (user.role === 'support') return Response.json({ error: 'Só a dona(o) ou a equipe pode apagar conversas.' }, { status: 403 }); await deleteChat(b.id); break;
    case 'available': await setAvailable(user.id, b.on); break;
  }
  return Response.json({ ok: true }, noStore);
}
