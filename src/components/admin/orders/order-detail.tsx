'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'motion/react';
import {
  Ban, ChevronDown, ChevronLeft, ChevronRight, CircleCheck, CreditCard, ExternalLink, Eye, Link2, Mail, MessageSquare, MoreHorizontal, Package, PackageCheck,
  Pencil, Printer, ShoppingBag, Tag, Truck,
  Zap,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import {
  addOrderNoteAction, buyLabelAction, cancelOrderAction, markDeliveredAction, markProcessingAction, revealCpfAction, saveAdminNoteAction, saveOrderTagsAction,
} from '@/lib/admin/actions/orders';
import { fmtDateTime } from '@/lib/admin/format';
import { Avatar, Card, CardTitle, Field, cx, inputCls, textareaCls } from '../ui/basic';
import { Button, Checkbox, useRunAction } from '../ui/controls';
import { Modal, useConfirm, useToast } from '../ui/feedback';
import { DropdownMenu } from '../ui/popover';
import { ChipsInput } from '../ui/editors';
import { ShipModal } from './ship-modal';

type OrderLite = {
  id: number; number: number; name: string; status: string; paymentStatus: string; trackingCode: string | null; trackingUrl: string | null;
  shippingLabelId: string | null; publicToken: string;
  /** pieces still held for this order (given back to stock when it is cancelled) */
  stockReserved?: boolean;
};

/* ---------------- header: more actions + prev/next (j/k) ---------------- */

export function OrderHeaderActions({ order, neighbors }: { order: OrderLite; neighbors: { newer: number | null; older: number | null } }) {
  const router = useRouter();
  const toast = useToast();
  const [cancelOpen, setCancelOpen] = useState(false);
  const canCancel = ['pending', 'paid', 'processing'].includes(order.status);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (document.querySelector('[role=dialog]')) return;
      if (e.key === 'j' && neighbors.older) router.push(`/admin/pedidos/${neighbors.older}/`);
      if (e.key === 'k' && neighbors.newer) router.push(`/admin/pedidos/${neighbors.newer}/`);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [neighbors, router]);
  const statusUrl = typeof window !== 'undefined' ? `${window.location.origin}/pedido/${order.publicToken}/` : '';
  const arrow = 'grid h-9 w-9 place-items-center rounded-lg border border-gray-200 bg-white text-gray-600 shadow-[0_1px_0_rgba(16,24,40,.05)] transition hover:bg-gray-50 disabled:opacity-40';
  return (
    <>
      <a href={`/admin/pedidos/${order.id}/imprimir/`} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 text-[13px] font-medium text-gray-800 shadow-[0_1px_0_rgba(16,24,40,.05)] hover:bg-gray-50">
        <Printer className="h-4 w-4" /> Imprimir
      </a>
      <DropdownMenu
        trigger={({ toggle, ref, open }) => (
          <button ref={ref} type="button" onClick={toggle} aria-expanded={open} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 text-[13px] font-medium text-gray-800 shadow-[0_1px_0_rgba(16,24,40,.05)] hover:bg-gray-50">
            <MoreHorizontal className="h-4 w-4" /> Mais ações <ChevronDown className="h-3.5 w-3.5 text-gray-400" />
          </button>
        )}
        items={[
          { label: 'Copiar link de acompanhamento', icon: Link2, onSelect: async () => { try { await navigator.clipboard.writeText(statusUrl); toast.success('Link copiado! Mande para a cliente.'); } catch { toast.error('Não foi possível copiar.'); } } },
          { label: 'Ver página do pedido (cliente)', icon: ExternalLink, href: `/pedido/${order.publicToken}/`, external: true },
          'divider',
          { label: 'Cancelar pedido', icon: Ban, danger: true, disabled: !canCancel, onSelect: () => setCancelOpen(true) },
        ]}
      />
      <div className="flex gap-1">
        <button type="button" className={arrow} disabled={!neighbors.newer} onClick={() => neighbors.newer && router.push(`/admin/pedidos/${neighbors.newer}/`)} aria-label="Pedido mais novo (K)" title="Pedido mais novo (K)"><ChevronLeft className="h-4 w-4" /></button>
        <button type="button" className={arrow} disabled={!neighbors.older} onClick={() => neighbors.older && router.push(`/admin/pedidos/${neighbors.older}/`)} aria-label="Pedido mais antigo (J)" title="Pedido mais antigo (J)"><ChevronRight className="h-4 w-4" /></button>
      </div>
      <CancelModal open={cancelOpen} onClose={() => setCancelOpen(false)} order={order} />
    </>
  );
}

/* ---------------- fulfillment actions (inside the items card) ---------------- */

const STEP_TEXT: Record<string, string> = {
  pending: 'Esperando a cliente pagar. O pedido vira "Pago" sozinho quando o pagamento for confirmado.',
  paid: 'Pago! Separe as peças e clique em "Marcar como enviado" quando postar.',
  processing: 'Em separação. Quando postar, clique em "Marcar como enviado" e cole o rastreio.',
  shipped: 'A caminho da cliente. Quando ela receber, marque como entregue.',
  delivered: 'Entregue. Pedido concluído.',
  cancelled: 'Pedido cancelado.',
  refunded: 'Pedido reembolsado.',
};

export function FulfillmentActions({ order, canBuyLabel, isOwner }: { order: OrderLite; canBuyLabel: boolean; isOwner: boolean }) {
  const { run, pending } = useRunAction();
  const confirm = useConfirm();
  const router = useRouter();
  const [shipOpen, setShipOpen] = useState(false);
  const canShip = ['paid', 'processing'].includes(order.status);
  return (
    <div className="flex flex-col gap-3 border-t border-gray-100 bg-gray-50/60 px-4 py-3.5 sm:px-5">
      <p className="text-xs leading-relaxed text-gray-600">{STEP_TEXT[order.status]}</p>
      <div className="flex flex-wrap justify-end gap-2 empty:hidden">
        {order.status === 'paid' && (
          <Button size="sm" loading={pending} onClick={() => run(() => markProcessingAction(order.id))}><Package className="h-4 w-4" /> Em separação</Button>
        )}
        {(canShip || order.status === 'shipped') && (canBuyLabel ? (
          <Button size="sm" loading={pending} onClick={async () => {
            if (!order.shippingLabelId && !(await confirm({ title: 'Gerar etiqueta no Melhor Envio?', message: 'O valor do frete será debitado da sua carteira do Melhor Envio.', confirmLabel: 'Gerar etiqueta' }))) return;
            run(() => buyLabelAction(order.id), { onSuccess: url => { if (url) window.open(url, '_blank', 'noopener'); } });
          }}><Tag className="h-4 w-4" /> {order.shippingLabelId ? 'Imprimir etiqueta' : 'Gerar etiqueta'}</Button>
        ) : order.status !== 'shipped' && (
          // Not connected: a disabled button inside a hover-only tooltip says nothing on a phone.
          // Keep it clickable and explain what is missing, with a way to fix it.
          <Button size="sm" onClick={async () => {
            const tip = 'Enquanto isso, poste nos Correios e cole o rastreio em "Marcar como enviado".';
            if (!isOwner) {
              await confirm({ title: 'Melhor Envio não conectado', message: `Para gerar etiquetas por aqui, a dona da loja precisa conectar o Melhor Envio em Integrações. ${tip}`, confirmLabel: 'Entendi' });
              return;
            }
            if (await confirm({ title: 'Conecte o Melhor Envio', message: `Para gerar a etiqueta por aqui, conecte sua conta do Melhor Envio em Integrações. ${tip}`, confirmLabel: 'Conectar agora' }))
              router.push('/admin/integracoes/?abrir=melhorenvio');
          }}><Tag className="h-4 w-4" /> Gerar etiqueta</Button>
        ))}
        {canShip && <Button size="sm" variant="primary" onClick={() => setShipOpen(true)}><Truck className="h-4 w-4" /> Marcar como enviado</Button>}
        {order.status === 'shipped' && <>
          <Button size="sm" onClick={() => setShipOpen(true)}><Pencil className="h-4 w-4" /> Alterar rastreio</Button>
          <Button size="sm" variant="primary" loading={pending} onClick={async () => {
            if (await confirm({ title: 'Marcar como entregue?', message: 'A cliente vai receber um e-mail pedindo para avaliar os produtos.', confirmLabel: 'Marcar como entregue' }))
              run(() => markDeliveredAction(order.id));
          }}><PackageCheck className="h-4 w-4" /> Marcar como entregue</Button>
        </>}
      </div>
      <ShipModal open={shipOpen} onClose={() => setShipOpen(false)} orders={[{ id: order.id, number: order.number, name: order.name, trackingCode: order.trackingCode, trackingUrl: order.trackingUrl }]} />
    </div>
  );
}

function CancelModal({ open, onClose, order }: { open: boolean; onClose: () => void; order: OrderLite }) {
  const { run, pending } = useRunAction();
  const toast = useToast();
  const paid = order.paymentStatus === 'approved';
  const [refund, setRefund] = useState(paid);
  const [reason, setReason] = useState('');
  return (
    <Modal open={open} onClose={onClose} title={`Cancelar pedido #${order.number}?`} size="sm"
      footer={<>
        <Button onClick={onClose}>Voltar</Button>
        <Button variant="danger" loading={pending} onClick={() => run(() => cancelOrderAction(order.id, { refund, reason }), {
          success: false,
          onSuccess: r => {
            const parts = ['Pedido cancelado.'];
            if (r?.refunded) parts.push('O dinheiro foi devolvido para a cliente.');
            if (r?.releasedStock) parts.push('As peças reservadas voltaram para o estoque.');
            toast.success(parts.join(' '));
            onClose();
          },
        })}>Sim, cancelar pedido</Button>
      </>}>
      <div className="space-y-4 text-[13px] text-gray-600">
        <p>{order.stockReserved ? 'As peças reservadas voltam para o estoque. ' : ''}Isso não pode ser desfeito.</p>
        {paid && (
          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-gray-200 p-3">
            <Checkbox checked={refund} onChange={setRefund} className="mt-0.5" />
            <span><b className="font-medium text-gray-900">Devolver o dinheiro para a cliente</b><br /><span className="text-xs">Faz o reembolso automático no meio de pagamento.</span></span>
          </label>
        )}
        <Field label="Motivo (opcional)" htmlFor="cancel-reason">
          <input id="cancel-reason" value={reason} onChange={e => setReason(e.target.value)} className={inputCls} placeholder="Ex.: cliente desistiu" />
        </Field>
      </div>
    </Modal>
  );
}

/* ---------------- timeline ---------------- */

const EVENT_ICON: Record<string, LucideIcon> = {
  created: ShoppingBag, payment: CreditCard, shipping: Truck, status: CircleCheck, email: Mail, tracking: Truck, note: MessageSquare, stock: Package, tags: Tag, upsell: Zap,
};
const dayKey = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(iso));
function dayLabel(iso: string) {
  const k = dayKey(iso), today = dayKey(new Date().toISOString()), y = dayKey(new Date(Date.now() - 864e5).toISOString());
  if (k === today) return 'Hoje';
  if (k === y) return 'Ontem';
  return new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', day: 'numeric', month: 'long', year: 'numeric' });
}
const timeOf = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' });

export function Timeline({ orderId, events, me }: { orderId: number; me: string; events: { id: number; type: string; message: string; actor: string | null; createdAt: string }[] }) {
  const { run, pending } = useRunAction();
  const [note, setNote] = useState('');
  const send = () => { if (note.trim()) run(() => addOrderNoteAction(orderId, note), { success: 'Comentário publicado.', onSuccess: () => setNote('') }); };
  let lastDay = '';
  return (
    <div>
      <div className="relative mb-6 flex gap-3">
        <Avatar name={me} size={32} />
        <div className="min-w-0 flex-1 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm focus-within:border-[#7a2e3f] focus-within:ring-2 focus-within:ring-[#7a2e3f]/20">
          <textarea value={note} onChange={e => setNote(e.target.value)} rows={2} placeholder="Escreva um comentário… (só a equipe vê)"
            onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send(); } }}
            className="block w-full resize-none px-3 py-2.5 text-[13px] outline-none placeholder:text-gray-400" />
          <div className="flex items-center justify-between border-t border-gray-100 bg-gray-50/70 px-2 py-1.5">
            <span className="px-1 text-[11px] text-gray-400">Só a equipe vê os comentários</span>
            <Button size="sm" variant="primary" loading={pending} disabled={!note.trim()} onClick={send}>Publicar</Button>
          </div>
        </div>
      </div>
      {events.length === 0 ? <p className="text-[13px] text-gray-500">Nada registrado ainda.</p> : (
        <ol className="relative ml-4 border-l-2 border-gray-200 pl-6">
          {events.map((e, i) => {
            const Icon = EVENT_ICON[e.type] ?? CircleCheck;
            const d = dayKey(e.createdAt);
            const header = d !== lastDay ? dayLabel(e.createdAt) : null;
            lastDay = d;
            const isNote = e.type === 'note';
            return (
              <motion.li key={e.id} initial={{ opacity: 0, x: -4 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: Math.min(i, 10) * 0.02 }} className="relative pb-4 last:pb-0">
                {header && <p className="mb-2.5 mt-1 text-xs font-semibold text-gray-500">{header}</p>}
                <span className={cx('absolute -left-[35px] grid h-5 w-5 place-items-center rounded-full ring-4 ring-white', header ? 'top-[30px]' : 'top-0.5', isNote ? 'bg-amber-100 text-amber-700' : 'bg-gray-100 text-gray-500')}>
                  <Icon className="h-3 w-3" />
                </span>
                <div className="flex items-start justify-between gap-3">
                  <div className={cx('min-w-0 text-[13px]', isNote ? 'rounded-xl rounded-tl-sm bg-amber-50 px-3 py-2 text-amber-950 ring-1 ring-amber-100' : 'text-gray-800')}>
                    {isNote && e.actor && <p className="mb-0.5 text-[11px] font-semibold text-amber-800">{e.actor}</p>}
                    <p className="whitespace-pre-line break-words">{e.message}</p>
                    {!isNote && e.actor && e.actor !== 'system' && <p className="text-[11px] text-gray-400">{e.actor === 'webhook' ? 'automático' : e.actor}</p>}
                  </div>
                  <span className="shrink-0 pt-0.5 text-[11px] tabular-nums text-gray-400" title={fmtDateTime(e.createdAt)}>{timeOf(e.createdAt)}</span>
                </div>
              </motion.li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

/* ---------------- side cards ---------------- */

export function CpfReveal({ orderId, masked, canReveal }: { orderId: number; masked: string; canReveal: boolean }) {
  const { run, pending } = useRunAction();
  const [full, setFull] = useState<string | null>(null);
  return (
    <div className="flex items-center gap-2">
      <span className="w-4 text-center text-[10px] font-bold text-gray-400">CPF</span>
      <span className="font-mono text-[13px]">{full ?? masked}</span>
      {canReveal && !full && (
        <button className="inline-flex items-center gap-1 text-xs font-medium text-[#66253a] hover:underline disabled:opacity-50" disabled={pending}
          onClick={() => run(() => revealCpfAction(orderId), { success: false, onSuccess: v => setFull(v ?? null) })}>
          <Eye className="h-3.5 w-3.5" /> mostrar
        </button>
      )}
    </div>
  );
}

export function AdminNoteCard({ orderId, initial, customerNote }: { orderId: number; initial: string; customerNote: string | null }) {
  const { run, pending } = useRunAction();
  const [value, setValue] = useState(initial);
  const [editing, setEditing] = useState(false);
  return (
    <Card>
      <CardTitle action={!editing && <button onClick={() => setEditing(true)} className="grid h-7 w-7 place-items-center rounded-md text-gray-400 hover:bg-gray-100 hover:text-gray-700" aria-label="Editar observação"><Pencil className="h-3.5 w-3.5" /></button>}>Observações</CardTitle>
      {customerNote && <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-[13px] text-amber-950 ring-1 ring-amber-100"><b className="block text-[11px] font-semibold text-amber-800">A cliente escreveu:</b>{customerNote}</p>}
      {editing ? (
        <>
          <textarea autoFocus value={value} onChange={e => setValue(e.target.value)} className={textareaCls} placeholder="Ex.: embrulhar para presente" />
          <div className="mt-2 flex justify-end gap-2">
            <Button size="sm" onClick={() => { setValue(initial); setEditing(false); }}>Cancelar</Button>
            <Button size="sm" variant="primary" loading={pending} onClick={() => run(() => saveAdminNoteAction(orderId, value), { onSuccess: () => setEditing(false) })}>Salvar</Button>
          </div>
        </>
      ) : value ? <p className="whitespace-pre-line text-[13px] text-gray-700">{value}</p> : <p className="text-[13px] text-gray-400">{customerNote ? 'Nenhuma observação da equipe.' : 'Nenhuma observação.'}</p>}
    </Card>
  );
}

export function TagsCard({ orderId, initial }: { orderId: number; initial: string[] }) {
  const { run, pending } = useRunAction();
  const [tags, setTags] = useState(initial);
  const dirty = JSON.stringify(tags) !== JSON.stringify(initial);
  return (
    <Card>
      <CardTitle description="Etiquetas para você organizar (ex.: troca, presente, vip).">Tags</CardTitle>
      <ChipsInput value={tags} onChange={setTags} placeholder="Digite e aperte Enter" lower />
      {dirty && <div className="mt-2 flex justify-end"><Button size="sm" variant="primary" loading={pending} onClick={() => run(() => saveOrderTagsAction(orderId, tags))}>Salvar tags</Button></div>}
    </Card>
  );
}
