'use client';
// Compra em 1 clique: which pieces, for how much and for how long, with the real offer page beside it.
import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Plus, Sparkles, TriangleAlert, X } from 'lucide-react';
import { brl } from '@/lib/money';
import { offerProductAction, saveOfferPartAction } from '@/lib/admin/actions/offers';
import type { OfferProduct, UpsellItem, UpsellSettings } from '@/lib/offers/types';
import { UpsellStep } from '@/components/checkout/UpsellStep';
import { Card, CardTitle, EmptyState, Field, Layout, cx, inputCls, textareaCls } from '../ui/basic';
import { Button, Switch, useRunAction } from '../ui/controls';
import { MoneyInput } from '../ui/editors';
import { NumberInput } from '../ui/select';
import { ProductPickerModal, type PickerProduct } from '../ui/product-picker';
import { PowerCard, PreviewCard, useDraft } from './shared';

const MAX = 6;
const TIMES = [10, 15, 30, 60];
/** price with the discount, ending in ,90 */
const off = (price: number, percent: number) => Math.max(100, Math.floor((price * (100 - percent)) / 100 / 100) * 100 - 10);

export function UpsellForm({ initial, products, loaded, now, pixReady }: { initial: UpsellSettings; products: PickerProduct[]; loaded: OfferProduct[]; now: number; pixReady: boolean }) {
  const { v, set, bar } = useDraft(initial, x => saveOfferPartAction('upsell', x));
  const [info, setInfo] = useState<Record<number, OfferProduct | null>>(() => Object.fromEntries(initial.items.map(b => [b.productId, loaded.find(p => p.id === b.productId) ?? null])));
  const [picking, setPicking] = useState(false);
  const [percent, setPercent] = useState(20);
  const { run } = useRunAction();
  const priceOf = (id: number) => products.find(p => p.id === id)?.price ?? 0;
  const patch = (id: string, p: Partial<UpsellItem>) => set({ items: v.items.map(b => (b.id === id ? { ...b, ...p } : b)) });
  const choose = (ids: number[]) => {
    const keep = v.items.filter(i => ids.includes(i.productId));
    const added = ids.filter(i => !keep.some(k => k.productId === i)).slice(0, MAX - keep.length);
    set({ items: [...keep, ...added.map(productId => ({ id: Math.random().toString(36).slice(2, 10).padEnd(6, '0'), enabled: true, productId, priceCents: off(priceOf(productId), percent) }))] });
    for (const productId of added) if (!(productId in info)) run(() => offerProductAction(productId), { success: false, onSuccess: r => setInfo(s => ({ ...s, [productId]: r ?? null })) });
  };
  const items = v.items.filter(b => b.enabled).flatMap(b => { const product = info[b.productId]; return product ? [{ id: b.id, priceCents: b.priceCents, product, prefer: [] }] : []; });
  return (
    <>
      <Layout
        main={<>
          <PowerCard on={v.enabled} onChange={enabled => set({ enabled })} title="Compra em 1 clique" text="Depois de pagar, ela vê uma página só com a oferta. Se tocar em “EU QUERO”, o Pix já sai na hora. Se tocar em “NÃO QUERO”, vai para a página de obrigado." />
          {!pixReady && <Card className="border-amber-200 bg-amber-50"><p className="flex items-start gap-2 text-[13px] text-amber-900"><TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" /><span>O Pix está desligado, então a oferta não aparece. <Link href="/admin/configuracoes/pagamentos/" className="font-semibold underline">Ligar o Pix</Link></span></p></Card>}
          <Card>
            <CardTitle description="A primeira da lista aparece grande e as outras em fotinhos para ela trocar. Se ela já comprou a peça, ou a peça esgotou, a loja pula sozinha.">Quais peças oferecer?</CardTitle>
            {!v.items.length && <EmptyState compact icon={Sparkles} title="Nenhuma peça ainda" description="Escolha de 1 a 3 peças que quase toda cliente levaria." />}
            <ul className="space-y-3">
              {v.items.map(b => {
                const p = products.find(x => x.id === b.productId);
                const price = p?.price ?? 0;
                return (
                  <li key={b.id} className="rounded-xl border border-gray-200 p-3.5">
                    <div className="flex items-center gap-3">
                      <span className="relative h-16 w-12 shrink-0 overflow-hidden rounded-lg bg-gray-100">{p?.image && <Image src={p.image} alt="" fill sizes="48px" className="object-cover" />}</span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-gray-900">{p?.title ?? 'Produto apagado'}</p>
                        <p className="text-xs text-gray-500">{p?.price != null ? `Preço normal: ${brl(p.price)}` : 'Tire este produto da lista'}</p>
                      </div>
                      <button type="button" onClick={() => set({ items: v.items.filter(x => x.id !== b.id) })} className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"><X className="h-3.5 w-3.5" /> Tirar</button>
                    </div>
                    <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
                      <Field label="Preço em 1 clique" hint={price && b.priceCents < price ? `${Math.round((1 - b.priceCents / price) * 100)}% mais barato que na loja` : undefined} className="w-44"><MoneyInput cents={b.priceCents || null} onChange={x => patch(b.id, { priceCents: x ?? 0 })} aria-label={`Preço em 1 clique de ${p?.title ?? 'produto'}`} /></Field>
                      <Switch checked={b.enabled} onChange={enabled => patch(b.id, { enabled })} label={b.enabled ? 'Ligada' : 'Desligada'} />
                    </div>
                    {price > 0 && b.priceCents >= price && <p className="mt-2 text-xs text-amber-700">O preço não está menor que o da loja.</p>}
                    {info[b.productId] === null && <p className="mt-2 text-xs text-amber-700">Este produto está sem estoque ou desligado. A oferta só aparece quando ele voltar.</p>}
                  </li>
                );
              })}
            </ul>
            <div className="mt-3 flex flex-wrap items-end gap-3">
              <Button variant={v.items.length ? 'secondary' : 'primary'} onClick={() => setPicking(true)}><Plus className="h-4 w-4" /> Escolher peças</Button>
              {v.items.length > 0 && <div className="flex items-end gap-2 sm:ml-auto">
                <Field label="Desconto em todas" className="w-32"><NumberInput value={percent} onChange={x => setPercent(x ?? 1)} min={1} max={90} suffix="%" aria-label="Desconto em todas" /></Field>
                <Button onClick={() => set({ items: v.items.map(i => (priceOf(i.productId) ? { ...i, priceCents: off(priceOf(i.productId), percent) } : i)) })}>Aplicar</Button>
              </div>}
            </div>
          </Card>
          <Card>
            <CardTitle description="Começa quando ela vê a oferta. Recarregar a página não dá mais tempo.">Por quanto tempo?</CardTitle>
            <div className="flex flex-wrap items-center gap-2">
              {TIMES.map(t => <button key={t} type="button" aria-pressed={v.minutes === t} onClick={() => set({ minutes: t })} className={cx('h-10 rounded-lg border px-3.5 text-[13px] font-medium', v.minutes === t ? 'border-[#5a1f2d] bg-[#5a1f2d] text-white' : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50')}>{t === 60 ? '1 hora' : `${t} min`}</button>)}
              <div className="w-36"><NumberInput value={v.minutes} onChange={x => set({ minutes: x ?? 1 })} min={1} max={1440} suffix="min" aria-label="Minutos" /></div>
            </div>
          </Card>
          <Card>
            <CardTitle>Textos</CardTitle>
            <div className="space-y-3">
              <Field label="Título" htmlFor="up-t"><input id="up-t" className={inputCls} value={v.title} maxLength={80} onChange={e => set({ title: e.target.value })} /></Field>
              <Field label="Texto" htmlFor="up-x"><textarea id="up-x" className={textareaCls} value={v.text} maxLength={240} onChange={e => set({ text: e.target.value })} /></Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Botão de comprar" htmlFor="up-b"><input id="up-b" className={inputCls} value={v.buttonLabel} maxLength={30} onChange={e => set({ buttonLabel: e.target.value })} /></Field>
                <Field label="Botão de recusar" htmlFor="up-n"><input id="up-n" className={inputCls} value={v.declineLabel ?? 'NÃO QUERO'} maxLength={30} onChange={e => set({ declineLabel: e.target.value })} /></Field>
              </div>
            </div>
          </Card>
          <Card className="bg-gray-50/60"><p className="text-[13px] leading-relaxed text-gray-600">A compra vira um pedido novo, sem frete, ligado ao primeiro. Em Pedidos e Rastreios aparece o aviso “Mande na mesma caixa”. Se ela não pagar o Pix, o pedido some sozinho e a peça volta para o estoque.</p></Card>
        </>}
        aside={<PreviewCard note={items.length ? 'Toque no botão para testar. Aqui nada é comprado.' : undefined}>
          {items.length ? <UpsellStep key={items.map(i => i.id).join()} preview token="" number={1024} onClose={() => {}} upsell={{ title: v.title, text: v.text, buttonLabel: v.buttonLabel, declineLabel: v.declineLabel || 'NÃO QUERO', closed: false, endsAt: new Date(now + v.minutes * 60_000).toISOString(), items, orders: [] }} />
            : <p className="py-6 text-center text-[13px] text-gray-500">Escolha uma peça para ver a oferta.</p>}
        </PreviewCard>} />
      <ProductPickerModal open={picking} onClose={() => setPicking(false)} products={products.filter(p => p.status === 'active')} selected={v.items.map(i => i.productId)} title={`Quais peças oferecer? (até ${MAX})`} onConfirm={choose} />
      {bar}
    </>
  );
}
