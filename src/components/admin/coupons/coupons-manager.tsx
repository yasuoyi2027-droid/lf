'use client';
import { useCallback, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { BadgePercent, CalendarClock, CircleDollarSign, Copy, Dices, Trash2, Truck } from 'lucide-react';
import { deleteCouponAction, saveCouponAction, type CouponInput } from '@/lib/admin/actions/coupons';
import { brl } from '@/lib/money';
import { Badge, Card, CardTitle, Field, inputCls } from '../ui/basic';
import { Button, CheckboxLabel, Switch, useRunAction } from '../ui/controls';
import { useConfirm, useToast } from '../ui/feedback';
import { MoneyInput } from '../ui/editors';
import { NumberInput, RadioCards, RadioList } from '../ui/select';
import { DatePicker } from '../ui/date-picker';
import { couponStatus, couponSummary } from '@/lib/admin/coupon-utils';
import { SaveBar } from '../ui/save-bar';

export type CouponStats = { usedCount: number; paidOrders: number; revenue: number; discountGiven: number };

const EMPTY: CouponInput = { code: '', type: 'percent', value: 10, minSubtotalCents: 0, maxUses: null, startsAt: null, endsAt: null, isActive: true };
const WORDS = ['ZALIE', 'VERAO', 'LINDA', 'AMEI', 'PROMO', 'VIP', 'BEMVINDA', 'FESTA', 'DIVA', 'BRILHO'];
function randomCode() {
  const w = WORDS[Math.floor(Math.random() * WORDS.length)];
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return w + Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
}

export function CouponEditor({ initial, stats, now }: { initial?: CouponInput & { id: number }; stats?: CouponStats; now: number }) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const start = initial ?? EMPTY;
  const [c, setC] = useState<CouponInput>(start);
  const [saved, setSaved] = useState(JSON.stringify(start));
  const [hasMin, setHasMin] = useState(start.minSubtotalCents > 0);
  const [hasLimit, setHasLimit] = useState(start.maxUses != null);
  const { run, pending } = useRunAction();
  const set = <K extends keyof CouponInput>(k: K, v: CouponInput[K]) => setC(s => ({ ...s, [k]: v }));
  const dirty = !initial || JSON.stringify(c) !== saved;
  const summary = useMemo(() => couponSummary(c), [c]);
  const st = couponStatus({ ...c, usedCount: stats?.usedCount ?? 0 }, now);

  const save = useCallback(() => {
    run(() => saveCouponAction({ ...c, minSubtotalCents: hasMin ? c.minSubtotalCents : 0, maxUses: hasLimit ? c.maxUses : null }), {
      onSuccess: id => { setSaved(JSON.stringify(c)); if (!initial && id) router.replace(`/admin/cupons/${id}/`); },
    });
  }, [c, hasMin, hasLimit, initial, run, router]);

  return (
    <>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-5">
        <div className="min-w-0 space-y-4 lg:space-y-5">
          <Card>
            <CardTitle description="Escolha o que a cliente ganha com o cupom.">Tipo de desconto</CardTitle>
            <RadioCards value={c.type} onChange={v => setC(s => s.type === v ? s : { ...s, type: v, value: v === 'percent' ? 10 : 0 })} options={[
              { value: 'percent', label: 'Porcentagem', description: 'Ex.: 10% de desconto', icon: BadgePercent },
              { value: 'fixed', label: 'Valor fixo', description: 'Ex.: R$ 20 de desconto', icon: CircleDollarSign },
              { value: 'free_shipping', label: 'Frete grátis', description: 'Entrega de graça', icon: Truck },
            ]} />
          </Card>

          <Card>
            <CardTitle description="É o que a cliente digita no carrinho. Use letras e números, sem espaço.">Código do cupom</CardTitle>
            <div className="flex gap-2">
              <input id="cp-code" autoFocus={!initial} value={c.code} onChange={e => set('code', e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))}
                className={inputCls + ' font-mono text-[15px] font-semibold uppercase tracking-wider placeholder:font-sans placeholder:text-sm placeholder:font-normal placeholder:normal-case placeholder:tracking-normal'} placeholder="Ex.: BEMVINDA10" maxLength={40} aria-label="Código do cupom" />
              <Button onClick={() => set('code', randomCode())}><Dices className="h-4 w-4" /> <span className="hidden sm:inline">Gerar código</span><span className="sm:hidden">Gerar</span></Button>
            </div>
          </Card>

          {c.type !== 'free_shipping' && (
            <Card>
              <CardTitle>Valor do desconto</CardTitle>
              <div className="max-w-xs">
                {c.type === 'percent'
                  ? <NumberInput value={c.value} onChange={v => set('value', v ?? 0)} min={1} max={100} suffix="%" aria-label="Porcentagem de desconto" />
                  : <MoneyInput cents={c.value || null} onChange={v => set('value', v ?? 0)} placeholder="0,00" aria-label="Valor do desconto" />}
              </div>
              {c.type === 'percent' && <div className="mt-3 flex flex-wrap gap-1.5">{[5, 10, 15, 20, 30].map(n => (
                <button key={n} type="button" onClick={() => set('value', n)} className={'h-7 rounded-full border px-3 text-xs font-medium transition ' + (c.value === n ? 'border-[#7a2e3f] bg-[#dcaeb5]/20 text-[#5a1f2d]' : 'border-gray-200 text-gray-600 hover:bg-gray-50')}>{n}%</button>
              ))}</div>}
            </Card>
          )}

          <Card>
            <CardTitle>Valor mínimo da compra</CardTitle>
            <RadioList value={hasMin ? 'min' : 'none'} onChange={v => setHasMin(v === 'min')} options={[
              { value: 'none', label: 'Qualquer valor' },
              { value: 'min', label: 'Só para compras a partir de um valor' },
            ]} />
            {hasMin && <div className="ml-7 mt-2 max-w-xs"><MoneyInput cents={c.minSubtotalCents || null} onChange={v => set('minSubtotalCents', v ?? 0)} placeholder="Ex.: 150,00" /></div>}
          </Card>

          <Card>
            <CardTitle>Limite de usos</CardTitle>
            <CheckboxLabel checked={hasLimit} onChange={v => { setHasLimit(v); if (v && !c.maxUses) set('maxUses', 100); }} hint="Quando chegar no limite, o cupom para de funcionar.">Limitar quantas vezes o cupom pode ser usado no total</CheckboxLabel>
            {hasLimit && <div className="ml-7 mt-2 max-w-[200px]"><NumberInput value={c.maxUses} onChange={v => set('maxUses', v)} min={1} max={100000} suffix="usos" aria-label="Limite de usos" /></div>}
          </Card>

          <Card>
            <CardTitle description="Deixe em branco para valer desde já e sem data para acabar.">Quando vale</CardTitle>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Começa em"><DatePicker value={c.startsAt} onChange={v => set('startsAt', v)} placeholder="Agora" aria-label="Data de início" /></Field>
              <Field label="Termina em"><DatePicker value={c.endsAt} onChange={v => set('endsAt', v)} placeholder="Sem data para acabar" min={c.startsAt ?? undefined} aria-label="Data de término" /></Field>
            </div>
          </Card>
        </div>

        <div className="min-w-0 space-y-4 lg:sticky lg:top-20 lg:self-start lg:space-y-5">
          <Card>
            <div className="mb-3 flex items-center justify-between gap-2">
              <span className="inline-flex max-w-full items-center gap-1.5 truncate rounded-lg border border-dashed border-[#7a2e3f]/60 bg-[#dcaeb5]/15 px-2.5 py-1 font-mono text-sm font-bold tracking-wider text-[#5a1f2d]">{c.code || 'SEU-CÓDIGO'}</span>
              <Badge tone={st.tone}>{st.label}</Badge>
            </div>
            <p className="mb-2 text-xs font-semibold text-gray-500">Resumo</p>
            <ul className="space-y-1.5 text-[13px] text-gray-700">
              {summary.map((s, i) => <li key={i} className="flex gap-2"><span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-gray-400" />{s}</li>)}
            </ul>
            <div className="mt-4 flex items-center justify-between border-t border-gray-100 pt-3">
              <Switch checked={c.isActive} onChange={v => set('isActive', v)} label={c.isActive ? 'Ligado' : 'Desligado'} />
              {c.code && <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(c.code); toast.success('Código copiado!'); } catch { /* ignore */ } }} className="inline-flex items-center gap-1 text-xs font-medium text-gray-500 hover:text-gray-900"><Copy className="h-3.5 w-3.5" /> Copiar</button>}
            </div>
          </Card>
          {stats && (
            <Card>
              <CardTitle>Resultados</CardTitle>
              <dl className="grid grid-cols-2 gap-3">
                <div><dt className="text-xs text-gray-500">Vezes usado</dt><dd className="text-lg font-semibold tabular-nums">{stats.usedCount}{c.maxUses ? <span className="text-sm font-normal text-gray-400"> / {c.maxUses}</span> : null}</dd></div>
                <div><dt className="text-xs text-gray-500">Pedidos pagos</dt><dd className="text-lg font-semibold tabular-nums">{stats.paidOrders}</dd></div>
                <div><dt className="text-xs text-gray-500">Vendas com o cupom</dt><dd className="text-lg font-semibold tabular-nums">{brl(stats.revenue)}</dd></div>
                <div><dt className="text-xs text-gray-500">Desconto dado</dt><dd className="text-lg font-semibold tabular-nums">{brl(stats.discountGiven)}</dd></div>
              </dl>
              {c.maxUses ? <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-gray-100"><div className="h-full rounded-full bg-[#7a2e3f]" style={{ width: `${Math.min(100, (stats.usedCount / c.maxUses) * 100)}%` }} /></div> : null}
            </Card>
          )}
          {!initial && <Card className="bg-[#dcaeb5]/10"><p className="flex gap-2 text-xs leading-relaxed text-gray-600"><CalendarClock className="h-4 w-4 shrink-0 text-[#66253a]" /> Depois de salvar, divulgue o código no Instagram, WhatsApp ou na barra de avisos da loja.</p></Card>}
        </div>
      </div>

      <div className="mt-6 flex flex-col-reverse gap-2 border-t border-gray-200 pt-5 sm:flex-row sm:justify-between">
        {initial ? (
          <Button variant="ghost" className="text-red-600 hover:bg-red-50 hover:text-red-700" onClick={async () => {
            if (await confirm({ title: `Excluir o cupom ${initial.code}?`, message: 'Pedidos antigos continuam com o desconto registrado.', confirmLabel: 'Excluir', danger: true }))
              run(() => deleteCouponAction(initial.id), { onSuccess: () => router.push('/admin/cupons/') });
          }}><Trash2 className="h-4 w-4" /> Excluir cupom</Button>
        ) : <span />}
        <div className="flex gap-2">
          <Link href="/admin/cupons/" className="inline-flex h-10 flex-1 items-center justify-center rounded-lg border border-gray-200 bg-white px-4 text-sm font-medium text-gray-800 shadow-sm hover:bg-gray-50 sm:flex-none">Voltar</Link>
          <Button variant="primary" className="flex-1 sm:flex-none" loading={pending} disabled={!dirty} onClick={save}>{initial ? 'Salvar' : 'Criar cupom'}</Button>
        </div>
      </div>
      {initial && <SaveBar dirty={dirty} saving={pending} onSave={save} onDiscard={() => { const v = JSON.parse(saved) as CouponInput; setC(v); setHasMin(v.minSubtotalCents > 0); setHasLimit(v.maxUses != null); }} />}
    </>
  );
}
