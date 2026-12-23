'use client';
import Image from 'next/image';
import Link from 'next/link';
import { Archive, BellRing, Eye, Link2, MessageCircle, RefreshCw, TicketPercent } from 'lucide-react';
import { archivePixAction, markPixContactedAction, sendPixCouponAction } from '@/lib/admin/actions/recovery';
import type { PixRow } from '@/lib/admin/queries/recovery';
import { fmtRelative } from '@/lib/admin/format';
import { tidyTitle } from '@/lib/colors';
import { brl } from '@/lib/money';
import { Avatar, Badge, btn, cx } from '../ui/basic';
import { useRunAction } from '../ui/controls';
import { useConfirm, useToast } from '../ui/feedback';
import { fmtPhone, waLink } from './carts-list';

function message(r: PixRow, store: string, percent?: number) {
  const first = r.name.split(' ')[0];
  const more = r.items.length - 1;
  const what = `${tidyTitle(r.items[0]?.title ?? 'pedido')}${more > 0 ? ` e mais ${more} ${more === 1 ? 'peça' : 'peças'}` : ''}`;
  if (percent) return `Oi, ${first}! Aqui é da ${store} 😊\nSeu pedido (${what}) ficou sem pagamento e consegui *${percent}% de desconto* para você fechar.\n\nÉ só tocar aqui, já abre com os seus dados e o cupom aplicado: ${r.couponLink}\n\nVale uma vez e por poucos dias. Qualquer dúvida me chama!`;
  return `Oi, ${first}! Aqui é da ${store} 😊\nVi que você gerou o Pix do seu pedido (${what}) e ele ainda não foi pago. Posso te ajudar com tamanho, entrega ou pagamento?\n\nSeu pedido está salvo aqui, é só tocar para pagar: ${r.link}`;
}

export function PixList({ rows, storeName }: { rows: PixRow[]; storeName: string }) {
  return <ul className="divide-y divide-gray-100">{rows.map(r => <PixItem key={r.id} r={r} storeName={storeName} />)}</ul>;
}

function PixItem({ r, storeName }: { r: PixRow; storeName: string }) {
  const { run, pending } = useRunAction();
  const confirm = useConfirm();
  const toast = useToast();
  const pieces = r.items.reduce((a, i) => a + i.quantity, 0);
  const value = <>{brl(r.totalCents)}<span className="block text-xs font-normal text-gray-500">{pieces} {pieces === 1 ? 'peça' : 'peças'}</span></>;
  return (
    <li className={cx('px-4 py-4 transition sm:px-5', pending && 'opacity-60')}>
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:gap-5">
        <div className="flex min-w-0 items-center gap-3 md:w-60 md:shrink-0">
          <Avatar name={r.name} size={38} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-gray-900">{r.name}</p>
            <p className="truncate text-xs text-gray-500">{r.phone ? fmtPhone(r.phone) : r.email}</p>
            <p className="text-xs text-gray-500">Pedido #{r.number} · {fmtRelative(r.createdAt)}{r.source && <> · veio de {r.source}</>}</p>
          </div>
          <p className="text-right text-sm font-semibold tabular-nums text-gray-900 md:hidden">{value}</p>
        </div>
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div className="flex shrink-0 -space-x-2">
            {r.items.slice(0, 3).map(i => (
              <span key={i.variantId} className="relative h-14 w-11 overflow-hidden rounded-md bg-gray-100 ring-2 ring-white">{i.imageUrl && <Image src={i.imageUrl} alt="" fill sizes="44px" className="object-cover" />}</span>
            ))}
          </div>
          <div className="min-w-0">
            <p className="line-clamp-2 text-[13px] text-gray-800">{r.items.map(i => `${i.quantity > 1 ? `${i.quantity}x ` : ''}${tidyTitle(i.title)}`).join(', ')}</p>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {r.paidAt ? <Badge tone="green">Pagou {fmtRelative(r.paidAt)}</Badge> : r.waiting ? <Badge tone="yellow">Esperando pagar</Badge> : <Badge>Pix venceu</Badge>}
              {r.contactedAt && <Badge tone="teal">Você chamou {fmtRelative(r.contactedAt)}</Badge>}
              {r.sent > 0 && <Badge tone="blue">{r.sent} {r.sent === 1 ? 'lembrete enviado' : 'lembretes enviados'}</Badge>}
              {r.revived && <Badge tone="purple">Gerou outro Pix</Badge>}
              {r.usedCoupon && <Badge tone="orange">{r.paidAt ? 'Comprou com o cupom' : 'Usou o cupom'}</Badge>}
              {r.couponLive && !r.paidAt && <Badge tone="orange">Cupom valendo</Badge>}
              {r.off && !r.paidAt && <Badge>Não quer lembretes</Badge>}
            </div>
          </div>
        </div>
        <p className="hidden w-24 shrink-0 text-right text-sm font-semibold tabular-nums text-gray-900 md:block">{value}</p>
        <div className="flex flex-wrap items-center gap-1.5 md:shrink-0 md:flex-nowrap">
          {r.phone && !r.paidAt && (
            <a href={waLink(r.phone, message(r, storeName))} target="_blank" rel="noreferrer" onClick={() => run(() => markPixContactedAction(r.id), { success: false })}
              className={cx(btn(r.contactedAt ? 'secondary' : 'primary', 'sm'), 'flex-1 md:flex-none')}><MessageCircle className="h-4 w-4" /> {r.contactedAt ? 'Chamar de novo' : 'Chamar no WhatsApp'}</a>
          )}
          {r.phone && r.coupon && (
            <a href={waLink(r.phone, message(r, storeName, r.coupon))} target="_blank" rel="noreferrer" onClick={() => run(() => sendPixCouponAction(r.id))}
              className={cx(btn('secondary', 'sm'), 'flex-1 md:flex-none')} title="Chamar no WhatsApp com o cupom"><TicketPercent className="h-4 w-4" /> Dar {r.coupon}%</a>
          )}
          <Link href={`/admin/pedidos/${r.id}/`} className={btn(r.paidAt ? 'secondary' : 'ghost', r.paidAt ? 'sm' : 'icon')} title="Ver pedido" aria-label="Ver pedido"><Eye className="h-4 w-4" />{r.paidAt && ' Ver pedido'}</Link>
          {!r.paidAt && <>
            <button type="button" className={btn('ghost', 'icon')} title="Copiar link do pagamento" aria-label="Copiar link do pagamento"
              onClick={() => navigator.clipboard.writeText(r.link).then(() => toast.success('Link copiado!'), () => toast.error('Não foi possível copiar.'))}><Link2 className="h-4 w-4" /></button>
            <button type="button" className={btn('ghost', 'icon')} title="Tirar da lista" aria-label="Tirar da lista" disabled={pending}
              onClick={async () => { if (await confirm({ title: 'Tirar da lista?', message: 'Ela para de receber os lembretes deste pedido. O link do pedido continua funcionando.', confirmLabel: 'Tirar da lista' })) run(() => archivePixAction(r.id)); }}><Archive className="h-4 w-4" /></button>
          </>}
        </div>
      </div>
    </li>
  );
}

export function PixHowItWorks() {
  const steps = [
    { icon: BellRing, t: 'A loja lembra sozinha', d: 'E-mail antes de vencer, quando vence, no dia seguinte e 3 dias depois. Para na hora em que ela paga.' },
    { icon: MessageCircle, t: 'Você chama', d: 'Um clique abre o WhatsApp com a mensagem e o link do pedido prontos.' },
    { icon: RefreshCw, t: 'Ela paga com um toque', d: 'O link gera outro Pix no mesmo valor, sem preencher nada de novo, por 5 dias.' },
  ];
  return (
    <div className="grid grid-cols-1 gap-3 px-4 pb-6 sm:grid-cols-3 sm:px-6">
      {steps.map(s => <div key={s.t} className="rounded-xl bg-gray-50 p-4 text-left"><s.icon className="h-5 w-5 text-[#66253a]" /><p className="mt-2 text-sm font-semibold text-gray-900">{s.t}</p><p className="mt-0.5 text-xs leading-relaxed text-gray-600">{s.d}</p></div>)}
    </div>
  );
}
