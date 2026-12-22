'use client';
import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, Check, MessageCircle, PackageCheck, X } from 'lucide-react';
import { advanceExchangeAction } from '@/lib/admin/actions/exchanges';
import { fmtDateTime, fmtRelative } from '@/lib/admin/format';
import type { ExchangeRow } from '@/lib/exchanges';
import { KIND_LABEL, STATUS_LABEL } from '@/lib/exchanges/types';
import { brl } from '@/lib/money';
import { Badge, Field, btn, inputCls, textareaCls } from '../ui/basic';
import { Button, CheckboxLabel, useRunAction } from '../ui/controls';
import { Modal } from '../ui/feedback';

type Ask = 'approved' | 'refused' | 'received' | 'done';
const TONE = { requested: 'yellow', approved: 'blue', received: 'blue', done: 'green', refused: 'gray', cancelled: 'gray' } as const;

export function ExchangeCard({ row: r, emailOn, storeName }: { row: ExchangeRow; emailOn: boolean; storeName: string }) {
  const { x } = r;
  const { run, pending } = useRunAction();
  const [ask, setAsk] = useState<Ask | null>(null);
  const [code, setCode] = useState('');
  const [reply, setReply] = useState('');
  const [restock, setRestock] = useState(x.kind !== 'defect');
  const open = (a: Ask) => { setReply(''); setAsk(a); };
  const go = () => {
    if (!ask) return;
    run(() => advanceExchangeAction(x.id, ask === 'approved' ? { to: ask, postingCode: code, reply } : ask === 'received' ? { to: ask, restock } : { to: ask, reply }),
      { success: emailOn ? undefined : 'Pronto! Avise a cliente pelo WhatsApp: o e-mail ainda não está ligado.', onSuccess: () => setAsk(null) });
  };
  const phone = r.phone?.replace(/\D/g, '');
  const wa = phone ? `https://wa.me/${phone.length <= 11 ? '55' : ''}${phone}?text=${encodeURIComponent(`Oi, ${r.name.split(' ')[0]}! Aqui é da ${storeName}. É sobre a ${KIND_LABEL[x.kind].toLowerCase()} do pedido #${r.number}.`)}` : null;
  const total = x.items.reduce((n, i) => n + i.priceCents * i.quantity, 0);
  const swap = x.items.some(i => i.wantVariantId);
  const T: Record<Ask, { title: string; ok: string; description: string }> = {
    approved: { title: 'Aprovar', ok: 'Aprovar e avisar', description: swap ? 'O tamanho novo fica separado no estoque para ela.' : 'Ela recebe as instruções para mandar a peça.' },
    refused: { title: 'Recusar', ok: 'Recusar e avisar', description: 'Ela vai ler o motivo.' },
    received: { title: 'A peça chegou?', ok: 'Sim, chegou', description: 'Confira a peça antes de confirmar.' },
    done: { title: 'Finalizar', ok: 'Finalizar e avisar', description: swap ? 'Use depois de mandar a peça nova.' : 'Use depois de devolver o dinheiro ou resolver com ela.' },
  };
  return (
    <article className="p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <Badge tone={x.kind === 'defect' ? 'red' : 'teal'} dot={false}>{KIND_LABEL[x.kind]}</Badge>
        <span className="text-[15px] font-semibold text-gray-900">{r.name}</span>
        <Link href={`/admin/pedidos/${x.orderId}/`} className="text-[13px] font-medium text-[#66253a] hover:underline">Pedido #{r.number}</Link>
        <span className="text-xs text-gray-500" title={fmtDateTime(x.createdAt)}>{fmtRelative(x.createdAt)}</span>
        <span className="ml-auto"><Badge tone={TONE[x.status]}>{STATUS_LABEL[x.status]}</Badge></span>
      </div>
      <ul className="mt-3 space-y-2">
        {x.items.map(i => (
          <li key={i.orderItemId} className="flex items-center gap-3">
            <span className="relative h-14 w-11 shrink-0 overflow-hidden rounded-md bg-gray-100">{i.imageUrl && <Image src={i.imageUrl} alt="" fill sizes="44px" className="object-cover" />}</span>
            <span className="min-w-0 text-[13px]">
              <span className="block truncate font-medium text-gray-900">{i.quantity}x {i.title}</span>
              <span className="flex flex-wrap items-center gap-1.5 text-gray-600">{i.variantTitle}{i.wantTitle && <><ArrowRight className="h-3.5 w-3.5" aria-label="quer" /><b className="text-gray-900">{i.wantTitle}</b></>}</span>
            </span>
          </li>
        ))}
      </ul>
      {x.message && <p className="mt-3 whitespace-pre-line rounded-lg bg-gray-50 px-3 py-2 text-[13px] text-gray-700">{x.message}</p>}
      {x.postingCode && <p className="mt-2 text-[13px] text-gray-600">Código de postagem: <b className="font-mono text-gray-900">{x.postingCode}</b></p>}
      {x.reply && <p className="mt-2 whitespace-pre-line text-[13px] text-gray-600"><b>Você respondeu:</b> {x.reply}</p>}
      {x.kind === 'return' && x.status === 'received' && <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-[13px] text-amber-900">Devolva {brl(total)} pelo painel do seu gateway (ou abra o pedido, se for devolver tudo) e depois clique em Finalizar.</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        {x.status === 'requested' && <><Button variant="primary" onClick={() => open('approved')}><Check className="h-4 w-4" /> Aprovar</Button><Button onClick={() => open('refused')}><X className="h-4 w-4" /> Recusar</Button></>}
        {x.status === 'approved' && <><Button variant="primary" onClick={() => open('received')}><PackageCheck className="h-4 w-4" /> A peça chegou</Button>{x.kind === 'defect' && <Button onClick={() => open('done')}>Finalizar sem receber</Button>}</>}
        {x.status === 'received' && <><Button variant="primary" onClick={() => open('done')}><Check className="h-4 w-4" /> Finalizar</Button><Button onClick={() => open('refused')}><X className="h-4 w-4" /> Recusar</Button></>}
        {wa && <a href={wa} target="_blank" rel="noreferrer" className={btn('ghost')}><MessageCircle className="h-4 w-4" /> WhatsApp</a>}
      </div>
      <Modal open={!!ask} onClose={() => setAsk(null)} title={ask ? T[ask].title : ''} description={ask ? T[ask].description : undefined}
        footer={ask && <><Button onClick={() => setAsk(null)}>Voltar</Button><Button variant="primary" loading={pending} onClick={go}>{T[ask].ok}</Button></>}>
        <div className="space-y-4">
          {ask === 'approved' && <Field label="Código de postagem dos Correios" htmlFor="x-c" hint="É a logística reversa. Se for combinar de outro jeito, deixe vazio e explique abaixo."><input id="x-c" className={inputCls + ' font-mono uppercase'} maxLength={40} value={code} onChange={e => setCode(e.target.value)} /></Field>}
          {ask === 'received' && <CheckboxLabel checked={restock} onChange={setRestock} hint="Desmarque se a peça veio com defeito ou usada.">Colocar a peça de volta no estoque</CheckboxLabel>}
          {ask && ask !== 'received' && <Field label={ask === 'refused' ? 'Por que não foi aprovada?' : ask === 'done' ? 'Recado para a cliente (opcional)' : 'Instruções para a cliente (opcional)'} htmlFor="x-t">
            <textarea id="x-t" className={textareaCls} maxLength={1500} value={reply} onChange={e => setReply(e.target.value)} placeholder={ask === 'done' ? (swap ? 'Ex.: Sua peça nova já foi! Rastreio: AA123456789BR' : 'Ex.: Fizemos o Pix de volta hoje.') : ask === 'approved' ? 'Ex.: Leve a peça embalada a uma agência dos Correios em até 5 dias.' : ''} /></Field>}
        </div>
      </Modal>
    </article>
  );
}
