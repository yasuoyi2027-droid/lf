'use client';
import Image from 'next/image';
import Link from 'next/link';
import { Check, Mail, MessageCircle, RotateCcw, Trash2 } from 'lucide-react';
import { deleteAlertAction, markAlertsAction } from '@/lib/admin/actions/recovery';
import type { AlertGroup } from '@/lib/admin/queries/recovery';
import { tidyTitle } from '@/lib/colors';
import { fmtRelative } from '@/lib/admin/format';
import { Badge, btn, cx } from '../ui/basic';
import { Button, useRunAction } from '../ui/controls';
import { fmtPhone, waLink } from './carts-list';

export function AlertsList({ groups, done, storeName, emailOn }: { groups: AlertGroup[]; done: boolean; storeName: string; emailOn: boolean }) {
  return <ul className="divide-y divide-gray-100">{groups.map(g => <Group key={g.variantId} g={g} done={done} storeName={storeName} emailOn={emailOn} />)}</ul>;
}

function Group({ g, done, storeName, emailOn }: { g: AlertGroup; done: boolean; storeName: string; emailOn: boolean }) {
  const { run, pending } = useRunAction();
  const text = `Oi! Aqui é da ${storeName} 😊\nVocê pediu para avisar: ${tidyTitle(g.title)}${g.variant ? ` (${g.variant})` : ''} chegou! Ainda tem, mas são poucas peças.\n\nGaranta a sua aqui: ${g.link}`;
  return (
    <li className={cx('px-4 py-4 sm:px-5', pending && 'opacity-60')}>
      <div className="flex items-center gap-3">
        <span className="relative h-16 w-12 shrink-0 overflow-hidden rounded-md bg-gray-100 ring-1 ring-black/5">{g.image && <Image src={g.image} alt="" fill sizes="48px" className="object-cover" />}</span>
        <div className="min-w-0 flex-1">
          <Link href={`/admin/produtos/${g.productId}/`} className="line-clamp-2 text-sm font-semibold text-gray-900 hover:underline">{g.title}</Link>
          <p className="text-xs text-gray-500">{g.variant || 'Tamanho único'}</p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            <Badge tone={g.back ? 'green' : 'gray'}>{g.back ? 'Chegou! Pode avisar' : 'Ainda esgotado'}</Badge>
            <Badge tone="teal" dot={false}>{g.people.length} {g.people.length === 1 ? 'pessoa' : 'pessoas'}</Badge>
          </div>
        </div>
        {!done && g.people.length > 1 && <Button size="sm" className="hidden sm:inline-flex" loading={pending} onClick={() => run(() => markAlertsAction(g.people.map(p => p.id), true), { success: 'Todas marcadas como avisadas.' })}><Check className="h-4 w-4" /> Já avisei todas</Button>}
      </div>
      <ul className="mt-3 divide-y divide-gray-100 rounded-xl border border-gray-100">
        {g.people.map(p => (
          <li key={p.id} className="flex items-center gap-2.5 px-3 py-2">
            {p.channel === 'whatsapp' ? <MessageCircle className="h-4 w-4 shrink-0 text-emerald-600" /> : <Mail className="h-4 w-4 shrink-0 text-sky-600" />}
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] text-gray-900">{p.channel === 'whatsapp' ? fmtPhone(p.contact) : p.contact}</p>
              <p className="text-xs text-gray-500">{p.notifiedAt ? `Avisada ${fmtRelative(p.notifiedAt)}` : `Pediu ${fmtRelative(p.createdAt)}`}{!done && p.channel === 'email' && (emailOn ? ' · o e-mail sai sozinho' : ' · conecte o e-mail para avisar sozinho')}</p>
            </div>
            {!done && g.back && p.channel === 'whatsapp' && (
              <a href={waLink(p.contact, text)} target="_blank" rel="noreferrer" onClick={() => run(() => markAlertsAction([p.id], true), { success: false })} className={btn('primary', 'sm')}>Avisar</a>
            )}
            {!done && !(g.back && p.channel === 'whatsapp') && <button type="button" disabled={pending} onClick={() => run(() => markAlertsAction([p.id], true), { success: 'Marcada como avisada.' })} className={btn('ghost', 'icon')} title="Já avisei" aria-label="Já avisei"><Check className="h-4 w-4" /></button>}
            {done && <button type="button" disabled={pending} onClick={() => run(() => markAlertsAction([p.id], false), { success: 'Voltou para a espera.' })} className={btn('ghost', 'icon')} title="Voltar para a espera" aria-label="Voltar para a espera"><RotateCcw className="h-4 w-4" /></button>}
            <button type="button" disabled={pending} onClick={() => run(() => deleteAlertAction(p.id))} className={btn('ghost', 'icon')} title="Apagar" aria-label="Apagar"><Trash2 className="h-4 w-4" /></button>
          </li>
        ))}
      </ul>
    </li>
  );
}
