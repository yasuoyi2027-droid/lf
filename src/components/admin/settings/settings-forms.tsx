'use client';
import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Plus, Trash2 } from 'lucide-react';
import { saveContactAction, saveGoogleVisibilityAction, savePaymentsAction, saveShippingAction, saveStoreAction } from '@/lib/admin/actions/settings';
import type { ActionResult } from '@/lib/admin/types';
import { brl } from '@/lib/money';
import type { IntegrationStatus } from '@/lib/admin/integrations-catalog';
import { Card, CardTitle, Field, cx, inputCls, textareaCls } from '../ui/basic';
import { Button, CheckboxLabel, Switch, useRunAction } from '../ui/controls';
import { MoneyInput } from '../ui/editors';
import { StatusBadge } from '../integrations/integrations-board';
import { NumberInput, Select } from '../ui/select';
import { SaveBar } from '../ui/save-bar';

/** Shared "dirty + save" plumbing for the settings cards. */
function useForm<T>(initial: T) {
  const [v, setV] = useState(initial);
  const [saved, setSaved] = useState(JSON.stringify(initial));
  const { run, pending } = useRunAction();
  const dirty = JSON.stringify(v) !== saved;
  const save = <R,>(fn: (v: T) => Promise<ActionResult<R>>) => run(() => fn(v), { onSuccess: () => setSaved(JSON.stringify(v)) });
  const set = (p: Partial<T>) => setV(o => ({ ...o, ...p }));
  const discard = () => setV(JSON.parse(saved) as T);
  return { v, set, dirty, pending, save, discard };
}

/** Bottom "Salvar" button + the Shopify-style save bar on top while there are unsaved changes. */
function SaveRow({ dirty, pending, onSave, onDiscard, label = 'Salvar' }: { dirty: boolean; pending: boolean; onSave: () => void; onDiscard: () => void; label?: string }) {
  return (
    <>
      <div className="mt-5 flex items-center justify-end gap-3">
        {dirty && <span className="text-xs font-medium text-amber-600">Alterações não salvas</span>}
        <Button variant="primary" loading={pending} disabled={!dirty} onClick={onSave}>{label}</Button>
      </div>
      <SaveBar dirty={dirty} saving={pending} onSave={onSave} onDiscard={onDiscard} />
    </>
  );
}

type StoreData = { name: string; legalFooter: string; domain: string };
type Contact = { email: string; whatsapp: string; whatsappDisplay: string; instagram: string; address: string; hours: string; contactSubtitle: string };

/** Store details + contact in one page with one save. */
export function StoreSettings({ store, contact }: { store: StoreData; contact: Contact }) {
  const f = useForm({ store, contact });
  const { run, pending } = useRunAction();
  const st = (p: Partial<StoreData>) => f.set({ store: { ...f.v.store, ...p } });
  const ct = (p: Partial<Contact>) => f.set({ contact: { ...f.v.contact, ...p } });
  const [saved, setSaved] = useState(JSON.stringify({ store, contact }));
  const dirty = JSON.stringify(f.v) !== saved;
  const save = () => run(async () => {
    const a = await saveStoreAction(f.v.store);
    if (!a?.ok) return a;
    return saveContactAction(f.v.contact);
  }, { success: 'Dados da loja salvos!', onSuccess: () => setSaved(JSON.stringify(f.v)) });
  const discard = () => f.set(JSON.parse(saved));
  return (
    <div className="space-y-4 lg:space-y-5">
      <Card>
        <CardTitle description="Aparece no site, nos e-mails e no rodapé. Logo e cores ficam em Loja online.">Sobre a loja</CardTitle>
        <div className="space-y-4">
          <Field label="Nome da loja" htmlFor="st-name"><input id="st-name" value={f.v.store.name} onChange={e => st({ name: e.target.value })} className={inputCls} maxLength={80} /></Field>
          <Field label="Endereço do site (domínio)" htmlFor="st-dom" hint="Só o endereço, sem https:// (ex.: minhaloja.com.br)."><input id="st-dom" value={f.v.store.domain} onChange={e => st({ domain: e.target.value })} className={inputCls} placeholder="minhaloja.com.br" /></Field>
          <Field label="Texto do rodapé" htmlFor="st-legal" hint="Ex.: razão social, CNPJ e direitos reservados."><textarea id="st-legal" value={f.v.store.legalFooter} onChange={e => st({ legalFooter: e.target.value })} className={textareaCls} rows={2} maxLength={300} /></Field>
        </div>
      </Card>
      <Card>
        <CardTitle description="Usado no rodapé, na página de contato e no botão do WhatsApp.">Contato</CardTitle>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="E-mail" htmlFor="ct-email"><input id="ct-email" type="email" value={f.v.contact.email} onChange={e => ct({ email: e.target.value })} className={inputCls} /></Field>
          <Field label="Instagram (link)" htmlFor="ct-ig"><input id="ct-ig" value={f.v.contact.instagram} onChange={e => ct({ instagram: e.target.value })} className={inputCls} placeholder="https://instagram.com/sualoja" /></Field>
          <Field label="WhatsApp (número)" htmlFor="ct-wa" hint="Com DDD. O +55 é colocado sozinho."><input id="ct-wa" inputMode="tel" value={f.v.contact.whatsapp} onChange={e => ct({ whatsapp: e.target.value })} className={inputCls} placeholder="+55 37 99999-9999" /></Field>
          <Field label="WhatsApp (como aparece no site)" htmlFor="ct-wad"><input id="ct-wad" value={f.v.contact.whatsappDisplay} onChange={e => ct({ whatsappDisplay: e.target.value })} className={inputCls} placeholder="(37) 99999-9999" /></Field>
          <Field label="Endereço" htmlFor="ct-addr" className="sm:col-span-2"><input id="ct-addr" value={f.v.contact.address} onChange={e => ct({ address: e.target.value })} className={inputCls} /></Field>
          <Field label="Horário de atendimento" htmlFor="ct-hours"><input id="ct-hours" value={f.v.contact.hours} onChange={e => ct({ hours: e.target.value })} className={inputCls} /></Field>
          <Field label="Frase da página de contato" htmlFor="ct-sub"><input id="ct-sub" value={f.v.contact.contactSubtitle} onChange={e => ct({ contactSubtitle: e.target.value })} className={inputCls} /></Field>
        </div>
      </Card>
      <SaveRow dirty={dirty} pending={pending} onSave={save} onDiscard={discard} />
    </div>
  );
}

/** Saves on click (a single switch does not need a save bar). */
export function GoogleVisibility({ visible }: { visible: boolean }) {
  const [on, setOn] = useState(visible);
  const { run, pending } = useRunAction();
  return (
    <Card className="mt-4 lg:mt-5">
      <label className="flex cursor-pointer items-start justify-between gap-4">
        <span>
          <span className="block text-sm font-semibold text-gray-900">Aparecer no Google</span>
          <span className="mt-0.5 block text-xs leading-relaxed text-gray-500">
            {on ? 'Quem pesquisar no Google pode achar esta loja.' : 'Escondida: o Google e os outros buscadores não conseguem abrir a loja. Anúncios e Instagram funcionam normalmente.'} Como as fotos e os textos são iguais aos da sua outra loja, deixar as duas no Google pode atrapalhar a posição delas.
          </span>
        </span>
        <Switch checked={on} disabled={pending} aria-label="Aparecer no Google" onChange={v => { setOn(v); run(() => saveGoogleVisibilityAction(v), { onError: () => setOn(!v) }); }} />
      </label>
    </Card>
  );
}

const METHODS = [
  { v: 'pix', l: 'Pix', h: 'O dinheiro cai na hora.' },
  { v: 'credit_card', l: 'Cartão de crédito', h: 'A cliente pode parcelar.' },
  { v: 'boleto', l: 'Boleto', h: 'Pode levar até 3 dias úteis para compensar.' },
] as const;
const BRANDS = ['visa', 'mastercard', 'amex', 'elo', 'hipercard', 'diners', 'discover', 'aura', 'pix'];
type Payments = { maxInstallments: number; minInstallmentCents: number; pixDiscountPercent: number; methods: ('pix' | 'credit_card' | 'boleto')[]; brands: string[]; cardUnavailable: boolean };
export function PaymentsForm({ initial }: { initial: Payments }) {
  const f = useForm(initial);
  const toggle = <T,>(list: T[], x: T, on: boolean) => (on ? [...list.filter(i => i !== x), x] : list.filter(i => i !== x));
  const example = 30000;
  const n = Math.max(1, Math.min(f.v.maxInstallments, Math.floor(example / Math.max(1, f.v.minInstallmentCents))));
  return (
    <div className="space-y-4 lg:space-y-5">
      <Card>
        <CardTitle description="Ligue as formas que a cliente pode escolher na hora de pagar."
          action={<Link href="/admin/integracoes/?aba=roteamento" className="inline-flex items-center gap-1 text-xs font-medium text-[#66253a] hover:underline">Quem recebe cada uma <ArrowRight className="h-3 w-3" /></Link>}>Formas de pagamento</CardTitle>
        <div className="divide-y divide-gray-100 rounded-xl border border-gray-200">
          {METHODS.map(m => (
            <label key={m.v} className="flex cursor-pointer items-center justify-between gap-3 px-3.5 py-3">
              <span><span className="block text-sm font-medium text-gray-900">{m.l}</span><span className="block text-xs text-gray-500">{m.h}</span></span>
              <Switch checked={f.v.methods.includes(m.v)} onChange={on => f.set({ methods: toggle(f.v.methods, m.v, on) })} />
            </label>
          ))}
          {f.v.methods.includes('credit_card') && (
            <label className="flex cursor-pointer items-center justify-between gap-3 bg-gray-50 px-3.5 py-3">
              <span><span className="block text-sm font-medium text-gray-900">Cartão indisponível no momento</span><span className="block text-xs text-gray-500">A loja continua mostrando as parcelas, mas na hora de pagar o cartão aparece apagado. Desligue quando o cartão estiver funcionando.</span></span>
              <Switch checked={f.v.cardUnavailable} onChange={on => f.set({ cardUnavailable: on })} />
            </label>
          )}
        </div>
      </Card>
      <Card>
        <CardTitle description="Regras para o parcelamento no cartão e o desconto no Pix.">Parcelas e descontos</CardTitle>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field label="Parcelar em até" htmlFor="pay-inst">
            <Select id="pay-inst" value={String(f.v.maxInstallments)} onChange={v => f.set({ maxInstallments: Number(v) })} aria-label="Parcelas sem juros"
              options={Array.from({ length: 12 }, (_, i) => i + 1).map(k => ({ value: String(k), label: k === 1 ? 'Só à vista' : `${k}x sem juros` }))} />
          </Field>
          <Field label="Parcela mínima" htmlFor="pay-min" hint="Cada parcela precisa ter pelo menos esse valor."><MoneyInput id="pay-min" cents={f.v.minInstallmentCents} onChange={c => f.set({ minInstallmentCents: c ?? 0 })} /></Field>
          <Field label="Desconto no Pix" htmlFor="pay-pix" hint="0 = sem desconto.">
            <NumberInput id="pay-pix" value={f.v.pixDiscountPercent} onChange={v => f.set({ pixDiscountPercent: v ?? 0 })} min={0} max={30} suffix="%" />
          </Field>
        </div>
        <p className="mt-4 rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-600">
          Exemplo: uma compra de {brl(example)} pode ser paga em até <b>{n}x de {brl(Math.ceil(example / n))}</b>{f.v.pixDiscountPercent > 0 && <> ou <b>{brl(Math.round(example * (1 - f.v.pixDiscountPercent / 100)))} no Pix</b></>}.
        </p>
      </Card>
      <Card>
        <CardTitle description="Os ícones que aparecem no rodapé da loja.">Bandeiras mostradas no rodapé</CardTitle>
        <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 sm:grid-cols-5">
          {BRANDS.map(b => <CheckboxLabel key={b} checked={f.v.brands.includes(b)} onChange={on => f.set({ brands: toggle(f.v.brands, b, on) })}>{b === 'amex' ? 'Amex' : b === 'pix' ? 'Pix' : b.charAt(0).toUpperCase() + b.slice(1)}</CheckboxLabel>)}
        </div>
      </Card>
      <SaveRow dirty={f.dirty} pending={f.pending} onDiscard={f.discard} onSave={() => f.save(savePaymentsAction)} />
    </div>
  );
}

type Rate = { name: string; priceCents: number; days: number };
type Shipping = { originCep: string; freeShippingMinCents: number | null; handlingDays: number; manualRates: Rate[] };
export function ShippingForm({ initial, melhorEnvio }: { initial: Shipping; melhorEnvio: IntegrationStatus }) {
  const f = useForm(initial);
  const setRate = (i: number, p: Partial<Rate>) => f.set({ manualRates: f.v.manualRates.map((r, j) => (j === i ? { ...r, ...p } : r)) });
  return (
    <div className="space-y-4 lg:space-y-5">
      <Card>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2"><p className="text-sm font-semibold text-gray-900">Cálculo automático (Melhor Envio)</p><StatusBadge status={melhorEnvio} /></div>
            <p className="mt-0.5 text-xs text-gray-500">{melhorEnvio === 'connected' ? 'O frete é calculado sozinho pelo CEP da cliente. A tabela fixa abaixo só é usada se ele falhar.' : 'Sem ele ligado, a loja usa a tabela de frete fixo abaixo.'}</p>
          </div>
          <Link href="/admin/integracoes/?abrir=melhorenvio" className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 text-sm font-medium text-gray-800 shadow-sm hover:bg-gray-50">{melhorEnvio === 'connected' ? 'Gerenciar' : 'Conectar'} <ArrowRight className="h-3.5 w-3.5" /></Link>
        </div>
      </Card>
      <Card>
        <CardTitle>Envio</CardTitle>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field label="CEP de onde sai o pacote" htmlFor="sh-cep"><input id="sh-cep" inputMode="numeric" value={f.v.originCep} onChange={e => f.set({ originCep: e.target.value })} className={inputCls} placeholder="00000-000" maxLength={9} /></Field>
          <Field label="Dias para postar" htmlFor="sh-days" hint="Somado ao prazo da transportadora.">
            <NumberInput id="sh-days" value={f.v.handlingDays} onChange={v => f.set({ handlingDays: v ?? 0 })} min={0} max={30} suffix="dias" />
          </Field>
          <Field label="Frete grátis acima de" htmlFor="sh-free" hint={f.v.freeShippingMinCents === 0 ? 'Grátis em todos os pedidos, na opção mais barata.' : 'Coloque 0 para dar grátis em todo pedido. Vazio = sem frete grátis.'}><MoneyInput id="sh-free" cents={f.v.freeShippingMinCents} onChange={c => f.set({ freeShippingMinCents: c })} placeholder="Sem frete grátis" /></Field>
        </div>
      </Card>
      <Card>
        <CardTitle description="Mesmo preço para todo o Brasil. O prazo é em dias úteis.">Tabela de frete fixo</CardTitle>
        {f.v.manualRates.length === 0 && <p className="rounded-xl border border-dashed border-gray-200 p-5 text-center text-sm text-gray-500">Nenhuma opção. Adicione pelo menos uma se não usar o Melhor Envio.</p>}
        {f.v.manualRates.length > 0 && (
          <div className="mb-1 hidden grid-cols-[1fr_9rem_8rem_2.5rem] gap-2 px-1 text-xs font-medium text-gray-500 sm:grid"><span>Nome</span><span>Preço</span><span>Prazo</span><span /></div>
        )}
        <div className="space-y-2">
          {f.v.manualRates.map((r, i) => (
            <div key={i} className="grid grid-cols-2 gap-2 rounded-xl border border-gray-200 p-2.5 sm:grid-cols-[1fr_9rem_8rem_2.5rem] sm:items-center sm:border-0 sm:p-0">
              <div className="col-span-2 flex gap-2 sm:col-span-1">
                <input value={r.name} onChange={e => setRate(i, { name: e.target.value })} placeholder="Nome (ex.: PAC)" className={inputCls} aria-label="Nome do frete" />
                <button type="button" onClick={() => f.set({ manualRates: f.v.manualRates.filter((_, j) => j !== i) })} className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-gray-400 hover:bg-red-50 hover:text-red-600 sm:hidden" aria-label="Remover frete"><Trash2 className="h-4 w-4" /></button>
              </div>
              <MoneyInput cents={r.priceCents} onChange={c => setRate(i, { priceCents: c ?? 0 })} aria-label="Preço do frete" />
              <NumberInput value={r.days} onChange={v => setRate(i, { days: v ?? 0 })} min={0} max={90} suffix="dias" aria-label="Prazo em dias úteis" />
              <button type="button" onClick={() => f.set({ manualRates: f.v.manualRates.filter((_, j) => j !== i) })} className="hidden h-10 w-10 place-items-center rounded-lg text-gray-400 hover:bg-red-50 hover:text-red-600 sm:grid" aria-label="Remover frete"><Trash2 className="h-4 w-4" /></button>
            </div>
          ))}
        </div>
        <Button size="sm" className="mt-3" disabled={f.v.manualRates.length >= 10} onClick={() => f.set({ manualRates: [...f.v.manualRates, { name: '', priceCents: 0, days: 5 }] })}><Plus className="h-4 w-4" /> Adicionar opção</Button>
      </Card>
      <SaveRow dirty={f.dirty} pending={f.pending} onDiscard={f.discard} onSave={() => f.save(saveShippingAction)} />
    </div>
  );
}
