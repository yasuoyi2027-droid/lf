'use client';
// "Marcar como enviado" flow: carrier + tracking code (one order or many at once).
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Mail, PackageCheck, Truck } from 'lucide-react';
import { markShippedAction } from '@/lib/admin/actions/orders';
import { CARRIERS, guessCarrier } from '@/lib/admin/order-status';
import { Field, inputCls } from '../ui/basic';
import { Button } from '../ui/controls';
import { Modal, useToast } from '../ui/feedback';
import { Select } from '../ui/select';

export type ShipTarget = { id: number; number: number; name: string; trackingCode: string | null; trackingUrl: string | null };

export function ShipModal({ open, onClose, orders, onDone }: { open: boolean; onClose: () => void; orders: ShipTarget[]; onDone?: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const single = orders.length === 1;
  const [carrier, setCarrier] = useState('correios');
  const [codes, setCodes] = useState<Record<number, string>>({});
  const [url, setUrl] = useState('');
  const [pending, setPending] = useState(false);
  const [last, setLast] = useState<ShipTarget[] | null>(null);
  if (open && orders !== last) {
    setLast(orders);
    setCodes(Object.fromEntries(orders.map(o => [o.id, o.trackingCode ?? ''])));
    setUrl(single ? orders[0].trackingUrl ?? '' : '');
    const g = single && orders[0].trackingCode ? guessCarrier(orders[0].trackingCode) : '';
    setCarrier(g || 'correios');
  }
  const linkFor = (code: string) => {
    const c = CARRIERS.find(x => x.value === carrier);
    return code.trim() && c ? c.url(code.trim().toUpperCase()) : '';
  };

  async function submit() {
    setPending(true);
    let ok = 0;
    const errors: string[] = [];
    for (const o of orders) {
      const code = (codes[o.id] ?? '').trim();
      const link = single && url.trim() ? url.trim() : linkFor(code);
      try {
        const r = await markShippedAction(o.id, { code, url: link });
        if (r?.ok) ok++; else if (r) errors.push(`#${o.number}: ${r.error}`);
      } catch { errors.push(`#${o.number}: falha de conexão`); }
    }
    setPending(false);
    if (ok) toast.success(single ? (codes[orders[0].id]?.trim() ? 'Pedido enviado! A cliente recebeu o rastreio por e-mail.' : 'Pedido marcado como enviado.') : `${ok} ${ok === 1 ? 'pedido enviado' : 'pedidos enviados'}.`);
    if (errors.length) toast.error(errors.slice(0, 3).join(' · '));
    if (ok) { router.refresh(); onDone?.(); onClose(); }
  }

  const anyCode = orders.some(o => (codes[o.id] ?? '').trim());
  return (
    <Modal open={open} onClose={onClose} size={single ? 'md' : 'lg'}
      title={single ? `Enviar pedido #${orders[0]?.number ?? ''}` : `Enviar ${orders.length} pedidos`}
      description="Escolha a transportadora e cole o código de rastreio. A cliente recebe um e-mail com o link para acompanhar."
      footer={<>
        <Button onClick={onClose}>Cancelar</Button>
        <Button variant="primary" loading={pending} onClick={submit}>
          {anyCode ? <><Mail className="h-4 w-4" /> Marcar como enviado e avisar</> : <><PackageCheck className="h-4 w-4" /> Marcar como enviado</>}
        </Button>
      </>}>
      <div className="space-y-4">
        <Field label="Transportadora" htmlFor="ship-carrier">
          <Select id="ship-carrier" value={carrier} onChange={setCarrier} options={CARRIERS.map(c => ({ value: c.value, label: c.label, icon: Truck }))} />
        </Field>
        {single ? (
          <>
            <Field label="Código de rastreio" htmlFor="ship-code" hint="Pode deixar vazio se ainda não tiver o código.">
              <input id="ship-code" autoFocus value={codes[orders[0]?.id] ?? ''} onChange={e => setCodes({ [orders[0].id]: e.target.value })}
                onBlur={e => { const g = guessCarrier(e.target.value); if (g) setCarrier(g); }} className={inputCls + ' font-mono uppercase placeholder:normal-case placeholder:font-sans'} placeholder="Ex.: AA123456789BR" />
            </Field>
            {carrier === 'outra' ? (
              <Field label="Link para acompanhar (opcional)" htmlFor="ship-url"><input id="ship-url" value={url} onChange={e => setUrl(e.target.value)} className={inputCls} placeholder="https://…" /></Field>
            ) : (codes[orders[0]?.id] ?? '').trim() ? (
              <p className="rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-500">A cliente vai receber este link: <span className="break-all text-gray-700">{linkFor(codes[orders[0].id])}</span></p>
            ) : null}
          </>
        ) : (
          <div>
            <p className="mb-1.5 text-[13px] font-medium text-gray-700">Códigos de rastreio</p>
            <div className="divide-y divide-gray-100 rounded-xl border border-gray-200">
              {orders.map(o => (
                <div key={o.id} className="flex items-center gap-3 px-3 py-2">
                  <div className="w-28 shrink-0 sm:w-40"><p className="text-[13px] font-semibold text-gray-900">#{o.number}</p><p className="truncate text-xs text-gray-500">{o.name}</p></div>
                  <input value={codes[o.id] ?? ''} onChange={e => setCodes(c => ({ ...c, [o.id]: e.target.value }))} className={inputCls + ' h-9 font-mono uppercase placeholder:normal-case placeholder:font-sans'} placeholder="Código (opcional)" aria-label={`Rastreio do pedido ${o.number}`} />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
