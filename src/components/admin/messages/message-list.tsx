'use client';
import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Mail, MailOpen, MessageCircle, Phone, ShoppingBag, Trash2 } from 'lucide-react';
import { deleteMessageAction, deleteSubscriberAction, markMessagesAction } from '@/lib/admin/actions/messages';
import { fmtDateTime, fmtRelative } from '@/lib/admin/format';
import { brl } from '@/lib/money';
import { Avatar, btn } from '../ui/basic';
import { Button, CopyButton, useRunAction } from '../ui/controls';
import { useConfirm } from '../ui/feedback';

type Msg = { id: number; name: string; email: string; phone: string | null; message: string; isRead: boolean; createdAt: string };
type Sender = { orders: number; spent: number; last: { id: number; number: number } | null } | null;

export function MessagePane({ m, sender, afterHref, explicit }: { m: Msg; sender: Sender; afterHref: string; explicit: boolean }) {
  const router = useRouter();
  const { run, pending } = useRunAction();
  const confirm = useConfirm();
  const marked = useRef(false);
  // opening a message marks it as read (quietly). Only when the person clicked it: the message that is
  // auto-selected when the inbox opens (or after a delete) must stay "não lida", or the counter drops by itself.
  useEffect(() => {
    if (m.isRead || marked.current || !explicit) return;
    marked.current = true;
    markMessagesAction([m.id], true).then(() => router.refresh()).catch(() => {});
  }, [m.id, m.isRead, explicit, router]);
  const digits = m.phone?.replace(/\D/g, '') ?? '';
  const wa = digits.length >= 10 ? `https://wa.me/${digits.length <= 11 ? '55' + digits : digits}` : null;
  const first = m.name.split(' ')[0];

  return (
    <article className="px-4 py-5 sm:px-6">
      <div className="flex items-start gap-3">
        <Avatar name={m.name} size={44} />
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold text-gray-900">{m.name}</p>
          <p className="flex items-center gap-1 text-xs text-gray-500"><span className="truncate">{m.email}</span><CopyButton value={m.email} label="Copiar e-mail" /></p>
          {m.phone && <p className="flex items-center gap-1 text-xs text-gray-500"><Phone className="h-3 w-3" /> {m.phone}</p>}
        </div>
        <span className="shrink-0 text-xs text-gray-400" title={fmtDateTime(m.createdAt)}>{fmtRelative(m.createdAt)}</span>
      </div>

      {sender && (
        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-[#dcaeb5]/15 px-3 py-2 text-xs text-[#5a1f2d]">
          <ShoppingBag className="h-3.5 w-3.5" />
          <span>Já é cliente: <b>{sender.orders} {sender.orders === 1 ? 'pedido pago' : 'pedidos pagos'}</b>{sender.spent > 0 && <> · gastou <b>{brl(sender.spent)}</b></>}</span>
          {sender.last && <Link href={`/admin/pedidos/${sender.last.id}/`} className="font-medium underline-offset-2 hover:underline">Último pedido #{sender.last.number}</Link>}
          <Link href={`/admin/clientes/${encodeURIComponent(m.email.toLowerCase())}/`} className="font-medium underline-offset-2 hover:underline">Ver cliente</Link>
        </div>
      )}

      <div className="mt-5 whitespace-pre-line rounded-2xl rounded-tl-sm bg-gray-50 px-4 py-3 text-[14px] leading-relaxed text-gray-800 ring-1 ring-gray-200/70">{m.message}</div>
      <p className="mt-1.5 text-[11px] text-gray-400">Enviada pelo formulário &quot;Fale conosco&quot; · {fmtDateTime(m.createdAt)}</p>

      <div className="mt-6 flex flex-wrap gap-2 border-t border-gray-100 pt-4">
        <a href={`mailto:${m.email}?subject=${encodeURIComponent('Re: seu contato')}&body=${encodeURIComponent(`Olá, ${first}!\n\n`)}`} className={btn('primary')}><Mail className="h-4 w-4" /> Responder por e-mail</a>
        {wa && <a href={wa} target="_blank" rel="noreferrer" className={btn('secondary')}><MessageCircle className="h-4 w-4" /> Chamar no WhatsApp</a>}
        <Button variant="ghost" loading={pending} onClick={() => run(() => markMessagesAction([m.id], false), { success: 'Marcada como não lida.' })}><MailOpen className="h-4 w-4" /> Marcar como não lida</Button>
        <Button variant="ghost" className="text-red-600 hover:bg-red-50 hover:text-red-700 sm:ml-auto" onClick={async () => {
          if (await confirm({ title: 'Excluir mensagem?', message: 'Ela some de vez (não dá para desfazer).', confirmLabel: 'Excluir', danger: true }))
            run(() => deleteMessageAction(m.id), { onSuccess: () => router.replace(afterHref, { scroll: false }) });
        }}><Trash2 className="h-4 w-4" /> Excluir</Button>
      </div>
    </article>
  );
}

export function SubscriberList({ rows }: { rows: { id: number; email: string; source: string | null; createdAt: string }[] }) {
  const { run } = useRunAction();
  const confirm = useConfirm();
  return (
    <ul className="divide-y divide-gray-100">
      {rows.map(s => (
        <li key={s.id} className="group flex items-center gap-3 px-4 py-2.5 sm:px-5">
          <Avatar name={s.email} size={30} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-medium text-gray-800">{s.email}</span>
            <span className="block text-xs text-gray-500">{s.source ? `${s.source} · ` : ''}{fmtRelative(s.createdAt)}</span>
          </span>
          <CopyButton value={s.email} label="Copiar e-mail" />
          <button onClick={async () => { if (await confirm({ title: 'Tirar da lista?', message: `${s.email} não vai mais aparecer na lista de e-mails.`, confirmLabel: 'Tirar da lista', danger: true })) run(() => deleteSubscriberAction(s.id)); }}
            className="grid h-8 w-8 place-items-center rounded-lg text-gray-400 hover:bg-red-50 hover:text-red-600 sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100" aria-label={`Tirar ${s.email} da lista`} title="Tirar da lista"><Trash2 className="h-4 w-4" /></button>
        </li>
      ))}
    </ul>
  );
}
