'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ExternalLink, Link2, MessageCircle, PackageCheck, Pencil, RefreshCw, Truck } from 'lucide-react';
import { markDeliveredAction, syncTrackingAction } from '@/lib/admin/actions/orders';
import type { TrackRow, TrackTab } from '@/lib/admin/queries/tracking';
import { Badge, btn, cx } from '../ui/basic';
import { BulkBar, Button, Checkbox, CopyButton, bulkBtn, useRunAction } from '../ui/controls';
import { useConfirm, useToast } from '../ui/feedback';
import { waLink } from '../recovery/carts-list';
import { ShipModal, type ShipTarget } from './ship-modal';

const day = (s: string) => new Date(s).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit' });
const target = (r: TrackRow): ShipTarget => ({ id: r.id, number: r.number, name: r.name, trackingCode: r.code, trackingUrl: r.url });
const VERB: Record<TrackTab, string> = { enviar: 'Pago', caminho: 'Enviado', atrasados: 'Enviado', entregues: 'Entregue' };

export function TrackingList({ rows, tab, storeName, now }: { rows: TrackRow[]; tab: TrackTab; storeName: string; now: number }) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const { run, pending } = useRunAction();
  const [ship, setShip] = useState<ShipTarget[]>([]);
  const [sel, setSel] = useState<number[]>([]);
  const chosen = rows.filter(r => sel.includes(r.id));
  const ago = (s: string) => { const d = Math.floor((now - new Date(s).getTime()) / 86_400_000); return d <= 0 ? 'hoje' : d === 1 ? 'há 1 dia' : `há ${d} dias`; };
  const message = (r: TrackRow) => `Oi, ${r.name.split(' ')[0]}! Aqui é da ${storeName}. ${r.status === 'delivered' ? `Seu pedido #${r.number} consta como entregue. Chegou tudo certinho?` : r.code ? `Seu pedido #${r.number} está a caminho. Código de rastreio: ${r.code}. Acompanhe aqui: ${r.link}` : `Seu pedido #${r.number} já está sendo preparado. Acompanhe aqui: ${r.link}`}`;
  const copyLink = async (r: TrackRow) => { try { await navigator.clipboard.writeText(r.link); toast.success('Link copiado! Mande para a cliente.'); } catch { toast.error('Não deu para copiar.'); } };
  const delivered = async (r: TrackRow) => {
    if (await confirm({ title: `O pedido #${r.number} chegou?`, message: 'Ele vai para “Entregues” e a cliente vê a mudança na página de rastreio.', confirmLabel: 'Sim, chegou' })) run(() => markDeliveredAction(r.id), { onSuccess: () => router.refresh() });
  };
  const icon = cx(btn('ghost', 'icon'), 'h-9 w-9 text-gray-500');
  return (
    <>
      <ul className="divide-y divide-gray-100">
        {rows.map(r => (
          <li key={r.id} className={cx('flex flex-col gap-3 px-4 py-3.5 sm:px-5 lg:flex-row lg:items-center', r.late && 'bg-red-50/40')}>
            <div className="flex min-w-0 flex-1 items-start gap-3">
              {tab === 'enviar' && <Checkbox className="mt-0.5" checked={sel.includes(r.id)} onChange={v => setSel(s => (v ? [...s, r.id] : s.filter(x => x !== r.id)))} label={`Selecionar pedido ${r.number}`} />}
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm"><Link href={`/admin/pedidos/${r.id}/`} className="font-semibold text-gray-900 hover:underline">#{r.number}</Link><span className="min-w-0 truncate text-gray-800">{r.name}</span>{r.late && <Badge tone="red">Atrasado</Badge>}{tab !== 'enviar' && tab !== 'entregues' && !r.code && <Badge tone="yellow">Sem código</Badge>}</p>
                <p className="mt-0.5 text-[13px] text-gray-500">{r.city} · {r.pieces} {r.pieces === 1 ? 'peça' : 'peças'} · {r.carrier}</p>
                {r.together.length > 0 && <p className="mt-1 inline-flex rounded-md bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-900">Mande na mesma caixa que {r.together.map(n => `#${n}`).join(', ')}</p>}
                <p className="mt-0.5 text-[13px] text-gray-500">{r.since ? `${VERB[tab]} ${ago(r.since)}` : ''}{r.due && tab !== 'entregues' ? <span className={cx(r.late && 'font-medium text-red-700')}>{` · ${r.late ? 'era para chegar' : 'chega'} até ${day(r.due)}`}</span> : null}</p>
              </div>
            </div>
            {r.code && (
              <div className="flex items-center gap-1 lg:w-60">
                <Truck className="h-4 w-4 shrink-0 text-gray-400" />
                {r.url ? <a href={r.url} target="_blank" rel="noreferrer" title="Abrir na transportadora" className="inline-flex min-w-0 items-center gap-1 truncate font-mono text-[13px] font-semibold text-[#5a1f2d] hover:underline">{r.code}<ExternalLink className="h-3 w-3 shrink-0" /></a> : <span className="truncate font-mono text-[13px] font-semibold text-gray-800">{r.code}</span>}
                <CopyButton value={r.code} label="Copiar código" className="shrink-0" />
              </div>
            )}
            <div className="flex items-center gap-1.5">
              {tab === 'enviar' && <Button variant="primary" size="sm" className="h-9" onClick={() => setShip([target(r)])}><Truck className="h-4 w-4" /> Enviar</Button>}
              {(tab === 'caminho' || tab === 'atrasados') && <>
                <Button size="sm" className="h-9" disabled={pending} onClick={() => delivered(r)}><PackageCheck className="h-4 w-4" /> Chegou</Button>
                <button type="button" className={icon} onClick={() => setShip([target(r)])} title={r.code ? 'Trocar o código' : 'Colocar o código'} aria-label={r.code ? 'Trocar o código' : 'Colocar o código'}><Pencil className="h-4 w-4" /></button>
              </>}
              <button type="button" className={icon} onClick={() => copyLink(r)} title="Copiar o link de rastreio da cliente" aria-label="Copiar o link de rastreio da cliente"><Link2 className="h-4 w-4" /></button>
              {r.phone && <a className={icon} href={waLink(r.phone, message(r))} target="_blank" rel="noreferrer" title="Avisar no WhatsApp" aria-label="Avisar no WhatsApp"><MessageCircle className="h-4 w-4" /></a>}
            </div>
          </li>
        ))}
      </ul>
      <BulkBar count={chosen.length} onClear={() => setSel([])}><button type="button" className={bulkBtn} onClick={() => setShip(chosen.map(target))}><Truck className="h-4 w-4" /> Enviar todos</button></BulkBar>
      <ShipModal open={ship.length > 0} orders={ship} onClose={() => setShip([])} onDone={() => setSel([])} />
    </>
  );
}

export function SyncButton() {
  const router = useRouter();
  const { run, pending } = useRunAction();
  return <Button loading={pending} onClick={() => run(() => syncTrackingAction(), { onSuccess: () => router.refresh() })}>{!pending && <RefreshCw className="h-4 w-4" />} Atualizar rastreios</Button>;
}
