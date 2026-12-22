'use client';
import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import { BadgeCheck, Check, CheckCheck, ExternalLink, MessageSquareReply, Package, RotateCcw, Trash2, X } from 'lucide-react';
import { approvePendingAction, deleteReviewsAction, replyReviewAction, setReviewStatusAction } from '@/lib/admin/actions/reviews';
import { fmtDateTime, fmtRelative } from '@/lib/admin/format';
import { Avatar, Badge, Stars, textareaCls } from '../ui/basic';
import { Button, useRunAction } from '../ui/controls';
import { useConfirm } from '../ui/feedback';

type Row = {
  id: number; name: string; email: string | null; rating: number; title: string | null; body: string; photoUrls: string[]; status: string; verifiedPurchase: boolean; source: string | null;
  adminReply: string | null; createdAt: string; productId: number; productTitle: string; productHandle: string; productImage: string | null; orderId: number | null;
};

const STATUS: Record<string, { label: string; tone: 'yellow' | 'green' | 'red' }> = {
  pending: { label: 'Esperando aprovação', tone: 'yellow' }, approved: { label: 'Aparece na loja', tone: 'green' }, rejected: { label: 'Rejeitada (escondida)', tone: 'red' },
};

export function ApproveAllButton({ total, productId }: { total: number; productId: number | null }) {
  const { run, pending } = useRunAction();
  const confirm = useConfirm();
  return (
    <Button loading={pending} onClick={async () => {
      if (await confirm({ title: `Aprovar ${total} avaliações?`, message: 'Todas as que esperam aprovação vão aparecer na loja. Leia algumas antes.', confirmLabel: 'Aprovar todas' }))
        run(() => approvePendingAction(productId));
    }}><CheckCheck className="h-4 w-4" /> Aprovar todas ({total})</Button>
  );
}

export function ReviewPane({ r, afterHref }: { r: Row; afterHref: string }) {
  const router = useRouter();
  const { run, pending } = useRunAction();
  const confirm = useConfirm();
  const [replying, setReplying] = useState(false);
  const [reply, setReply] = useState(r.adminReply ?? '');
  const st = STATUS[r.status] ?? STATUS.pending;
  const go = () => router.replace(afterHref, { scroll: false });
  const setStatus = (s: 'approved' | 'rejected' | 'pending') => run(() => setReviewStatusAction([r.id], s), { onSuccess: s === 'pending' ? undefined : go });

  return (
    <article className="px-4 py-5 sm:px-6">
      <Link href={`/admin/produtos/${r.productId}/`} className="flex items-center gap-3 rounded-xl border border-gray-200 p-2.5 transition hover:bg-gray-50">
        <span className="relative grid h-12 w-10 shrink-0 place-items-center overflow-hidden rounded-md bg-gray-100 text-gray-400">
          {r.productImage ? <Image src={r.productImage} alt="" fill sizes="40px" className="object-cover" /> : <Package className="h-4 w-4" />}
        </span>
        <span className="min-w-0 flex-1"><span className="block text-[11px] text-gray-500">Produto avaliado</span><span className="block truncate text-[13px] font-medium text-gray-900">{r.productTitle}</span></span>
        <ExternalLink className="mr-1 h-4 w-4 shrink-0 text-gray-400" />
      </Link>

      <div className="mt-5 flex items-start gap-3">
        <Avatar name={r.name} size={40} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-[15px] font-semibold text-gray-900">{r.name}</span>
            {r.verifiedPurchase && <Badge tone="teal" dot={false}><BadgeCheck className="h-3 w-3" /> Comprou na loja</Badge>}
            {r.source && <Badge dot={false}>Origem: {r.source}</Badge>}
          </div>
          <p className="text-xs text-gray-500" title={fmtDateTime(r.createdAt)}>{r.email ? `${r.email} · ` : ''}{fmtRelative(r.createdAt)}</p>
        </div>
        <Badge tone={st.tone}>{st.label}</Badge>
      </div>

      <div className="mt-4 flex items-center gap-2"><Stars value={r.rating} size={20} /><span className="text-sm font-medium text-gray-700">{r.rating} de 5</span></div>
      {r.title && <h2 className="mt-3 text-base font-semibold text-gray-900">{r.title}</h2>}
      <p className="mt-1.5 whitespace-pre-line text-[14px] leading-relaxed text-gray-700">{r.body}</p>
      {r.photoUrls.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {r.photoUrls.map(u => <a key={u} href={u} target="_blank" rel="noreferrer" className="relative h-24 w-24 overflow-hidden rounded-lg bg-gray-100 ring-1 ring-gray-200"><Image src={u} alt="Foto da cliente" fill sizes="96px" className="object-cover" /></a>)}
        </div>
      )}
      {r.orderId && <Link href={`/admin/pedidos/${r.orderId}/`} className="mt-3 inline-block text-xs font-medium text-[#66253a] hover:underline">Ver o pedido dessa cliente →</Link>}

      {r.adminReply && !replying && (
        <div className="mt-4 rounded-lg border-l-2 border-[#7a2e3f] bg-[#dcaeb5]/10 px-3 py-2 text-sm text-gray-700"><p className="mb-0.5 text-xs font-semibold text-[#66253a]">Sua resposta (aparece na loja)</p>{r.adminReply}</div>
      )}
      <AnimatePresence>
        {replying && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
            <textarea autoFocus value={reply} onChange={e => setReply(e.target.value)} className={textareaCls + ' mt-4'} placeholder="Escreva uma resposta. Ela aparece embaixo da avaliação, na loja." />
            <div className="mt-2 flex justify-end gap-2">
              <Button size="sm" onClick={() => { setReplying(false); setReply(r.adminReply ?? ''); }}>Cancelar</Button>
              <Button size="sm" variant="primary" loading={pending} onClick={() => run(() => replyReviewAction(r.id, reply), { onSuccess: () => setReplying(false) })}>Publicar resposta</Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="mt-6 flex flex-wrap gap-2 border-t border-gray-100 pt-4">
        {r.status !== 'approved' && <Button variant="primary" loading={pending} onClick={() => setStatus('approved')}><Check className="h-4 w-4" /> Aprovar e mostrar na loja</Button>}
        {r.status !== 'rejected' && <Button loading={pending} onClick={() => setStatus('rejected')}><X className="h-4 w-4" /> {r.status === 'approved' ? 'Esconder da loja' : 'Rejeitar'}</Button>}
        {r.status === 'rejected' && <Button variant="ghost" loading={pending} onClick={() => setStatus('pending')}><RotateCcw className="h-4 w-4" /> Voltar para aprovação</Button>}
        {!replying && <Button variant="ghost" onClick={() => setReplying(true)}><MessageSquareReply className="h-4 w-4" /> {r.adminReply ? 'Editar resposta' : 'Responder'}</Button>}
        <Button variant="ghost" className="text-red-600 hover:bg-red-50 hover:text-red-700 sm:ml-auto" onClick={async () => {
          if (await confirm({ title: 'Excluir avaliação?', message: 'Ela some de vez (não dá para desfazer).', confirmLabel: 'Excluir', danger: true })) run(() => deleteReviewsAction([r.id]), { onSuccess: go });
        }}><Trash2 className="h-4 w-4" /> Excluir</Button>
      </div>
    </article>
  );
}
