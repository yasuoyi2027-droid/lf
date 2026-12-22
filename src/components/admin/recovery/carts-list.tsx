'use client';
import Image from 'next/image';
import Link from 'next/link';
import { Archive, ArchiveRestore, CheckCheck, Link2, Mail, MessageCircle, MousePointerClick, Trash2 } from 'lucide-react';
import { archiveCartAction, deleteCartAction, markCartContactedAction } from '@/lib/admin/actions/recovery';
import type { CartRow } from '@/lib/admin/queries/recovery';
import { fmtRelative } from '@/lib/admin/format';
import { tidyTitle } from '@/lib/colors';
import { brl } from '@/lib/money';
import { Avatar, Badge, btn, cx } from '../ui/basic';
import { useRunAction } from '../ui/controls';
import { useConfirm, useToast } from '../ui/feedback';

export const waLink = (phone: string, text: string) => `https://wa.me/55${phone.replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '')}?text=${encodeURIComponent(text)}`;
export const fmtPhone = (p: string) => p.replace(/^(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3');

function message(r: CartRow, store: string) {
  const first = r.name.split(' ')[0];
  const what = r.items.length === 1 ? tidyTitle(r.items[0].title) : `${tidyTitle(r.items[0]?.title ?? '')} e mais ${r.items.length - 1} ${r.items.length === 2 ? 'peça' : 'peças'}`;
  return `Oi, ${first}! Aqui é da ${store} 😊\nVi que você escolheu ${what}, mas não terminou a compra. Posso te ajudar com tamanho, entrega ou pagamento?\n\nSeu carrinho está guardado aqui: ${r.link}`;
}

export function CartsList({ rows, storeName }: { rows: CartRow[]; storeName: string }) {
  return <ul className="divide-y divide-gray-100">{rows.map(r => <CartItem key={r.id} r={r} storeName={storeName} />)}</ul>;
}

function CartItem({ r, storeName }: { r: CartRow; storeName: string }) {
  const { run, pending } = useRunAction();
  const confirm = useConfirm();
  const toast = useToast();
  const pieces = r.items.reduce((a, i) => a + i.quantity, 0);
  return (
    <li className={cx('px-4 py-4 transition sm:px-5', pending && 'opacity-60')}>
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:gap-5">
        <div className="flex min-w-0 items-center gap-3 md:w-60 md:shrink-0">
          <Avatar name={r.name} size={38} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-gray-900">{r.name}</p>
            <p className="truncate text-xs text-gray-500">{r.phone ? fmtPhone(r.phone) : r.email}</p>
            <p className="text-xs text-gray-500">Parou {fmtRelative(r.updatedAt)}{r.source && <> · veio de {r.source}</>}</p>
          </div>
          <p className="text-right text-sm font-semibold tabular-nums text-gray-900 md:hidden">{brl(r.subtotalCents)}<span className="block text-xs font-normal text-gray-500">{pieces} {pieces === 1 ? 'peça' : 'peças'}</span></p>
        </div>

        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div className="flex shrink-0 -space-x-2">
            {r.items.slice(0, 3).map(i => (
              <span key={i.variantId} className="relative h-14 w-11 overflow-hidden rounded-md bg-gray-100 ring-2 ring-white">{i.imageUrl && <Image src={i.imageUrl} alt="" fill sizes="44px" className="object-cover" />}</span>
            ))}
          </div>
          <div className="min-w-0">
            <p className="line-clamp-2 text-[13px] text-gray-800">{r.items.map(i => `${i.quantity > 1 ? `${i.quantity}x ` : ''}${i.title}`).join(', ')}</p>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {r.status === 'recovered' && <Badge tone="green">Comprou{r.orderNumber ? ` · pedido #${r.orderNumber}` : ''}</Badge>}
              {r.contactedAt && <Badge tone="teal">Você chamou {fmtRelative(r.contactedAt)}</Badge>}
              {r.emailSentAt && <Badge tone="blue">E-mail enviado</Badge>}
              {r.openedAt && r.status !== 'recovered' && <Badge tone="purple">Abriu o link</Badge>}
            </div>
          </div>
        </div>

        <p className="hidden w-24 shrink-0 text-right text-sm font-semibold tabular-nums text-gray-900 md:block">{brl(r.subtotalCents)}<span className="block text-xs font-normal text-gray-500">{pieces} {pieces === 1 ? 'peça' : 'peças'}</span></p>

        <div className="flex items-center gap-1.5 md:shrink-0">
          {r.status === 'recovered' ? (
            r.orderId && <Link href={`/admin/pedidos/${r.orderId}/`} className={btn('secondary', 'sm')}><CheckCheck className="h-4 w-4" /> Ver pedido</Link>
          ) : r.phone ? (
            <a href={waLink(r.phone, message(r, storeName))} target="_blank" rel="noreferrer" onClick={() => run(() => markCartContactedAction(r.id), { success: false })}
              className={cx(btn(r.contactedAt ? 'secondary' : 'primary', 'sm'), 'flex-1 md:flex-none')}><MessageCircle className="h-4 w-4" /> {r.contactedAt ? 'Chamar de novo' : 'Chamar no WhatsApp'}</a>
          ) : (
            <a href={`mailto:${r.email}?subject=${encodeURIComponent('Seu carrinho está guardado')}&body=${encodeURIComponent(message(r, storeName))}`} onClick={() => run(() => markCartContactedAction(r.id), { success: false })}
              className={cx(btn('secondary', 'sm'), 'flex-1 md:flex-none')}><Mail className="h-4 w-4" /> Mandar e-mail</a>
          )}
          {r.status !== 'recovered' && <>
            <button type="button" className={btn('ghost', 'icon')} title="Copiar link do carrinho" aria-label="Copiar link do carrinho"
              onClick={() => navigator.clipboard.writeText(r.link).then(() => toast.success('Link copiado!'), () => toast.error('Não foi possível copiar.'))}><Link2 className="h-4 w-4" /></button>
            <button type="button" className={btn('ghost', 'icon')} title={r.status === 'archived' ? 'Voltar para a lista' : 'Arquivar'} aria-label={r.status === 'archived' ? 'Voltar para a lista' : 'Arquivar'} disabled={pending}
              onClick={() => run(() => archiveCartAction(r.id, r.status !== 'archived'))}>{r.status === 'archived' ? <ArchiveRestore className="h-4 w-4" /> : <Archive className="h-4 w-4" />}</button>
          </>}
          {r.status === 'archived' && (
            <button type="button" className={btn('ghost', 'icon')} title="Apagar" aria-label="Apagar" disabled={pending}
              onClick={async () => { if (await confirm({ title: 'Apagar este carrinho?', message: 'O link que a cliente recebeu para de funcionar.', confirmLabel: 'Apagar', danger: true })) run(() => deleteCartAction(r.id)); }}><Trash2 className="h-4 w-4" /></button>
          )}
        </div>
      </div>
    </li>
  );
}

export function CartsHowItWorks() {
  const steps = [
    { icon: MousePointerClick, t: 'A cliente parou', d: 'Ela preencheu nome e contato no checkout e saiu sem pagar.' },
    { icon: MessageCircle, t: 'Você chama', d: 'Um clique abre o WhatsApp com a mensagem e o link do carrinho prontos.' },
    { icon: CheckCheck, t: 'Ela termina', d: 'O link abre com as peças de volta. Se comprar, aparece em Recuperados.' },
  ];
  return (
    <div className="grid grid-cols-1 gap-3 px-4 pb-6 sm:grid-cols-3 sm:px-6">
      {steps.map(s => (
        <div key={s.t} className="rounded-xl bg-gray-50 p-4 text-left">
          <s.icon className="h-5 w-5 text-[#66253a]" /><p className="mt-2 text-sm font-semibold text-gray-900">{s.t}</p><p className="mt-0.5 text-xs leading-relaxed text-gray-600">{s.d}</p>
        </div>
      ))}
    </div>
  );
}
