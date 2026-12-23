'use client';
import { useState } from 'react';
import { TicketPercent } from 'lucide-react';
import { saveOfferPartAction } from '@/lib/admin/actions/offers';
import type { OfferSettings } from '@/lib/offers/types';
import { Card, Field } from '../ui/basic';
import { Button, Switch, useRunAction } from '../ui/controls';
import { NumberInput, Segmented } from '../ui/select';

/** Discount for who made a Pix and did not pay, at the top of "Recuperar vendas". */
export function RecoveryCouponCard({ initial }: { initial: OfferSettings['recovery'] }) {
  const [v, setV] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const { run, pending } = useRunAction();
  const save = (next: OfferSettings['recovery']) => run(async () => { const r = await saveOfferPartAction('recovery', next); if (r.ok) setSaved(next); else setV(saved); return r; });
  const dirty = v.percent !== saved.percent || v.when !== saved.when;
  return (
    <Card className="mb-4 !p-4">
      <div className="flex items-start gap-3">
        <TicketPercent className="mt-0.5 h-5 w-5 shrink-0 text-[#66253a]" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-gray-900">Cupom para quem não pagou{saved.enabled && `: ${saved.percent}% OFF`}</p>
          <p className="mt-0.5 text-[13px] leading-relaxed text-gray-600">{saved.enabled ? 'Vai no e-mail com um link que abre a compra com os dados dela preenchidos e o cupom aplicado. Cada cupom vale uma vez.' : 'Desligado: os lembretes saem sem desconto.'}</p>
        </div>
        <Switch checked={v.enabled} disabled={pending} aria-label="Cupom para quem não pagou" onChange={enabled => { const n = { ...v, enabled }; setV(n); save(n); }} />
      </div>
      {v.enabled && (
        <div className="mt-3 flex flex-wrap items-end gap-3 border-t border-gray-100 pt-3">
          <Field label="Desconto" className="w-28"><NumberInput value={v.percent} onChange={x => setV({ ...v, percent: x ?? 1 })} min={1} max={90} suffix="%" aria-label="Desconto" /></Field>
          <Field label="Quando mandar"><Segmented value={v.when} onChange={when => setV({ ...v, when })} options={[{ value: 'day', label: 'No dia seguinte' }, { value: 'last', label: 'Só no 3º dia' }]} /></Field>
          {dirty && <Button variant="primary" loading={pending} onClick={() => save(v)}>Salvar</Button>}
          <p className="w-full text-xs text-gray-500">Vale para os próximos Pix gerados. Quem já recebeu um cupom continua com ele.</p>
        </div>
      )}
    </Card>
  );
}
