'use client';
import { saveExchangeSettingsAction } from '@/lib/admin/actions/exchanges';
import type { ExchangeSettings } from '@/lib/exchanges/types';
import { Card, Field, inputCls, textareaCls } from '../ui/basic';
import { PowerCard, useDraft } from '../offers/shared';

export function ExchangeSettingsForm({ initial }: { initial: ExchangeSettings }) {
  const { v, set, bar } = useDraft(initial, saveExchangeSettingsAction);
  const num = (s: string) => Number(s.replace(/\D/g, '').slice(0, 3)) || 0;
  return (
    <div className="space-y-4">
      <PowerCard on={v.enabled} onChange={enabled => set({ enabled })} title="Trocas pelo site" text="A cliente pede troca ou devolução na página do pedido e em Minha conta." />
      <Card>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Dias para trocar ou devolver" htmlFor="x-d" hint="Contam da entrega. Por lei, no mínimo 7."><input id="x-d" inputMode="numeric" className={inputCls} value={v.days || ''} onChange={e => set({ days: num(e.target.value) })} /></Field>
          <Field label="Dias para peça com defeito" htmlFor="x-f" hint="Por lei, no mínimo 90."><input id="x-f" inputMode="numeric" className={inputCls} value={v.defectDays || ''} onChange={e => set({ defectDays: num(e.target.value) })} /></Field>
        </div>
        <Field className="mt-4" label="O que a cliente lê antes de enviar" htmlFor="x-r"><textarea id="x-r" className={textareaCls} maxLength={1500} value={v.rules} onChange={e => set({ rules: e.target.value })} /></Field>
      </Card>
      {bar}
    </div>
  );
}
