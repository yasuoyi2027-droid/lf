'use client';
// Ofertas: prize bar, cart suggestions, checkout offer, thank-you page and general rules.
import { useState } from 'react';
import Image from 'next/image';
import { BadgePercent, CircleDollarSign, PartyPopper, Plus, Shirt, Sparkles, Tag, Trash2, Truck, Wallet, X, Hand } from 'lucide-react';
import { brl } from '@/lib/money';
import { offerProductAction, saveOfferPartAction } from '@/lib/admin/actions/offers';
import { barState } from '@/lib/offers/engine';
import { pieces, type Bump, type Goal, type OfferProduct, type OfferSettings } from '@/lib/offers/types';
import { GoalBar, OfferCard } from '@/components/offers/OfferBits';
import { throwConfetti } from '@/components/offers/Confetti';
import { BumpCard } from '@/components/checkout/BumpCard';
import { ThankYouCard } from '@/components/checkout/ThankYouCard';
import { Card, CardTitle, EmptyState, Field, Layout, inputCls, textareaCls } from '../ui/basic';
import { Button, Switch, useRunAction } from '../ui/controls';
import { MoneyInput } from '../ui/editors';
import { NumberInput, RadioCards, Select } from '../ui/select';
import { OrderedProducts, ProductPickerModal, type PickerProduct } from '../ui/product-picker';
import { PowerCard, PreviewCard, useDraft } from './shared';

/* ---------- prize bar ---------- */

export function BarForm({ initial, freeShipping }: { initial: OfferSettings['bar']; freeShipping: number | null }) {
  const { v, set, bar } = useDraft(initial, x => saveOfferPartAction('bar', x));
  const goals = v.goals;
  const max = Math.max(0, ...goals.map(g => g.at));
  const [at, setAt] = useState(Math.max(1, Math.floor(max * 0.6)));
  const byPieces = v.basis === 'pieces';
  const top = byPieces ? max + 1 : Math.round(max * 1.1);
  const { state } = barState({ ...v, enabled: true }, Math.min(at, top));
  const setGoal = (i: number, patch: Partial<Goal>) => set({ goals: goals.map((g, j) => (j === i ? { ...g, ...patch } : g)) });
  const add = () => set({ goals: [...goals, byPieces ? { at: max ? max + 1 : 2, reward: 'percent', value: Math.min(90, (goals.at(-1)?.reward === 'percent' ? goals.at(-1)!.value : 0) + 5) } : { at: max ? max + 100_00 : 200_00, reward: 'percent', value: 5 }] });
  return (
    <>
      <Layout
        main={<>
          <PowerCard on={v.enabled} onChange={enabled => set({ enabled })} title="Barra de prêmios no carrinho" text="Quanto mais a cliente leva, mais ela ganha. A barra enche na frente dela e solta confete quando chega no prêmio." />
          <Card>
            <CardTitle>A barra enche por</CardTitle>
            <RadioCards columns={2} value={v.basis} onChange={basis => { if (basis !== v.basis) { set({ basis, goals: [] }); setAt(1); } }} options={[
              { value: 'pieces', label: 'Quantidade de peças', description: 'Ex.: leve 3 peças e ganhe 10%', icon: Shirt },
              { value: 'amount', label: 'Valor da compra', description: 'Ex.: compre R$ 300 e ganhe 10%', icon: Wallet },
            ]} />
          </Card>
          <Card>
            <CardTitle description="Até 4 prêmios. Vale sempre o maior que a cliente alcançou.">Prêmios</CardTitle>
            {!goals.length && <EmptyState compact icon={PartyPopper} title="Nenhum prêmio ainda" description="Crie o primeiro. Ex.: 2 peças, 5% de desconto." />}
            <ul className="space-y-3">
              {goals.map((g, i) => (
                <li key={i} className="rounded-xl border border-gray-200 p-3.5">
                  <div className="mb-2.5 flex items-center justify-between"><p className="text-[13px] font-semibold text-gray-900">Prêmio {i + 1}</p>
                    <button type="button" onClick={() => set({ goals: goals.filter((_, j) => j !== i) })} className="grid h-8 w-8 place-items-center rounded-lg text-gray-400 hover:bg-red-50 hover:text-red-600" aria-label={`Apagar prêmio ${i + 1}`}><Trash2 className="h-4 w-4" /></button></div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Field label={byPieces ? 'Quando levar' : 'Quando comprar'}>{byPieces
                      ? <NumberInput value={g.at} onChange={x => setGoal(i, { at: x ?? 0 })} min={1} max={50} suffix={g.at === 1 ? 'peça' : 'peças'} aria-label="Peças" />
                      : <MoneyInput cents={g.at || null} onChange={x => setGoal(i, { at: x ?? 0 })} placeholder="200,00" aria-label="Valor da compra" />}</Field>
                    <Field label="Ela ganha"><Select value={g.reward} onChange={r => { const reward = r as Goal['reward']; setGoal(i, { reward, value: reward === 'percent' ? 10 : reward === 'fixed' ? 20_00 : 0, ...(reward === 'bundle' ? { at: Math.max(2, g.at) } : {}) }); }} options={[
                      { value: 'percent', label: '% de desconto', icon: BadgePercent }, { value: 'fixed', label: 'R$ de desconto', icon: CircleDollarSign }, { value: 'free_shipping', label: 'Frete grátis', icon: Truck },
                      ...(byPieces ? [{ value: 'bundle', label: `Leve ${Math.max(2, g.at)} por R$`, icon: Tag }] : []),
                    ]} aria-label="Tipo de prêmio" /></Field>
                    {g.reward !== 'free_shipping' && <Field label={g.reward === 'bundle' ? `Preço das ${g.at} juntas` : 'Quanto'}>{g.reward === 'percent'
                      ? <NumberInput value={g.value} onChange={x => setGoal(i, { value: x ?? 0 })} min={1} max={90} suffix="%" aria-label="Desconto" />
                      : <MoneyInput cents={g.value || null} onChange={x => setGoal(i, { value: x ?? 0 })} placeholder={g.reward === 'bundle' ? '59,90' : undefined} aria-label={g.reward === 'bundle' ? 'Preço das peças juntas' : 'Desconto em reais'} />}</Field>}
                  </div>
                  {g.reward === 'bundle' && g.value > 0 && <p className="mt-2 text-xs text-gray-600">A cada {g.at} peças, ela paga {brl(g.value)} nas {g.at} juntas. Vale para qualquer peça da loja.</p>}
                  {g.reward === 'free_shipping' && freeShipping === 0 && <p className="mt-2 text-xs text-amber-700">Hoje o frete já é grátis em todo pedido, então este prêmio não muda nada. Prefira um desconto.</p>}
                </li>
              ))}
            </ul>
            {goals.length < 4 && <Button className="mt-3" size="sm" onClick={add}><Plus className="h-4 w-4" /> Adicionar prêmio</Button>}
          </Card>
        </>}
        aside={
          <PreviewCard note="Mexa para simular o carrinho enchendo.">
            {state ? (
              <>
                <GoalBar bar={state} />
                <label className="mt-4 block text-xs text-gray-600">Carrinho com <b>{byPieces ? pieces(Math.min(at, top)) : brl(Math.min(at, top))}</b>
                  <input type="range" min={0} max={top} step={byPieces ? 1 : 10_00} value={Math.min(at, top)} className="mt-1 w-full accent-[#7a2e3f]"
                    onChange={e => { const n = Number(e.target.value); if (goals.some(g => at < g.at && n >= g.at)) throwConfetti(); setAt(n); }} />
                </label>
              </>
            ) : <p className="py-6 text-center text-[13px] text-gray-500">Crie um prêmio para ver a barra.</p>}
          </PreviewCard>} />
      {bar}
    </>
  );
}

/* ---------- cart suggestions ---------- */

function PickMode({ mode, ids, products, onChange, autoText }: { mode: 'auto' | 'manual'; ids: number[]; products: PickerProduct[]; onChange: (p: { mode?: 'auto' | 'manual'; productIds?: number[] }) => void; autoText: string }) {
  return (
    <>
      <RadioCards columns={2} value={mode} onChange={m => onChange({ mode: m })} options={[
        { value: 'auto', label: 'Automático', description: autoText, icon: Sparkles },
        { value: 'manual', label: 'Eu escolho', description: 'Você monta a lista e a ordem', icon: Hand },
      ]} />
      {mode === 'manual' && <div className="mt-4"><OrderedProducts ids={ids} onChange={productIds => onChange({ productIds })} products={products} /></div>}
    </>
  );
}

export function RecsForm({ initial, products, sample }: { initial: OfferSettings['recs']; products: PickerProduct[]; sample: OfferProduct[] }) {
  const { v, set, bar } = useDraft(initial, x => saveOfferPartAction('recs', x));
  return (
    <>
      <Layout
        main={<>
          <PowerCard on={v.enabled} onChange={enabled => set({ enabled })} title="Sugestões no carrinho" text="Mostra peças que combinam, com um botão para adicionar sem sair do carrinho." />
          <Card><CardTitle>Título</CardTitle><input className={inputCls} value={v.title} maxLength={60} onChange={e => set({ title: e.target.value })} aria-label="Título" /></Card>
          <Card>
            <CardTitle description="Só aparecem peças com estoque e que ainda não estão no carrinho.">Quais peças sugerir?</CardTitle>
            <PickMode mode={v.mode} ids={v.productIds} products={products} onChange={set} autoText="Primeiro o que completa uma promoção, depois o que combina e o que mais vende" />
          </Card>
          <Card>
            <CardTitle description="Com uma destas no carrinho, a cliente vê só os outros modelos e cores dela, nenhuma outra peça.">Peças que sugerem só elas mesmas</CardTitle>
            <OrderedProducts ids={v.ownOnly ?? []} onChange={ownOnly => set({ ownOnly })} products={products} />
          </Card>
        </>}
        aside={
          <PreviewCard note={v.mode === 'manual' ? 'Exemplo com peças da loja. As suas aparecem depois de salvar.' : undefined}>
            <p className="mb-2 text-sm font-bold">{v.title}</p>
            <div inert className="flex gap-3 overflow-hidden">{sample.slice(0, 3).map(p => <OfferCard key={p.id} p={p} width={130} />)}</div>
          </PreviewCard>} />
      {bar}
    </>
  );
}

/* ---------- checkout offer (order bump) ---------- */

export function BumpsForm({ initial, products, loaded }: { initial: Bump[]; products: PickerProduct[]; loaded: OfferProduct[] }) {
  const { v: box, setV, bar } = useDraft({ list: initial }, x => saveOfferPartAction('bumps', x.list));
  const list = box.list;
  const setList = (l: Bump[]) => setV({ list: l });
  const [info, setInfo] = useState<Record<number, OfferProduct | null>>(() => Object.fromEntries(initial.map(b => [b.productId, loaded.find(p => p.id === b.productId) ?? null])));
  const [picking, setPicking] = useState<string | 'new' | null>(null);
  const [checked, setChecked] = useState<Record<string, number | null>>({});
  const { run } = useRunAction();
  const patch = (id: string, p: Partial<Bump>) => setList(list.map(b => (b.id === id ? { ...b, ...p } : b)));
  const pick = (productId: number) => {
    const p = products.find(x => x.id === productId);
    const price = p?.price ?? 0;
    // starts 15% below the store price, ending in ,90
    const priceCents = Math.max(100, Math.floor((price * 0.85) / 100) * 100 - 10);
    if (picking === 'new') setList([...list, { id: Math.random().toString(36).slice(2, 10).padEnd(6, '0'), enabled: true, productId, priceCents, title: 'Leve junto com desconto', text: 'Só nesta compra, por um preço especial.' }]);
    else if (picking) patch(picking, { productId, priceCents });
    if (!(productId in info)) run(() => offerProductAction(productId), { success: false, onSuccess: r => setInfo(s => ({ ...s, [productId]: r ?? null })) });
  };
  const views = list.filter(b => b.enabled).flatMap(b => { const product = info[b.productId]; return product ? [{ id: b.id, title: b.title, text: b.text, priceCents: b.priceCents, when: b.when ?? 'other' as const, product }] : []; });
  return (
    <>
      <Layout
        main={<>
          <Card>
            <CardTitle description="Antes de pagar, a cliente vê uma peça com preço especial e adiciona com um toque. Funciona melhor com 1 ou 2 peças baratas.">Ofertas na hora de pagar</CardTitle>
            {!list.length && <EmptyState compact icon={Sparkles} title="Nenhuma oferta ainda" description="Escolha uma peça barata que combine com quase tudo, como uma regata." />}
            <ul className="space-y-3">
              {list.map((b, i) => {
                const p = products.find(x => x.id === b.productId);
                const price = p?.price ?? 0;
                return (
                  <li key={b.id} className="rounded-xl border border-gray-200 p-3.5">
                    <div className="flex items-center gap-3">
                      <span className="relative h-14 w-11 shrink-0 overflow-hidden rounded-lg bg-gray-100">{p?.image && <Image src={p.image} alt="" fill sizes="44px" className="object-cover" />}</span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-gray-900">{p?.title ?? 'Produto apagado'}</p>
                        <p className="text-xs text-gray-500">{p?.price != null ? `Preço normal: ${brl(p.price)}` : 'Escolha outro produto'}</p>
                      </div>
                      <Button size="sm" onClick={() => setPicking(b.id)}>Trocar</Button>
                    </div>
                    <Field label="Para quem aparece" className="mt-3">
                      <RadioCards columns={2} value={b.when ?? 'other'} onChange={when => patch(b.id, { when })} options={[
                        { value: 'other', label: 'Quem não está levando esta peça', description: 'Para vender uma peça diferente junto.' },
                        { value: 'same', label: 'Quem já está levando esta peça', description: 'Para levar mais 1 dela, em outra cor ou tamanho.' },
                      ]} />
                    </Field>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      <Field label="Preço especial" hint={price && b.priceCents < price ? `${Math.round((1 - b.priceCents / price) * 100)}% mais barato que na loja` : undefined}><MoneyInput cents={b.priceCents || null} onChange={x => patch(b.id, { priceCents: x ?? 0 })} aria-label="Preço especial" /></Field>
                      <Field label="Título" htmlFor={`bump-t-${i}`}><input id={`bump-t-${i}`} className={inputCls} value={b.title} maxLength={60} onChange={e => patch(b.id, { title: e.target.value })} /></Field>
                      <Field label="Texto" htmlFor={`bump-x-${i}`} className="sm:col-span-2"><input id={`bump-x-${i}`} className={inputCls} value={b.text} maxLength={160} onChange={e => patch(b.id, { text: e.target.value })} /></Field>
                    </div>
                    {price > 0 && b.priceCents >= price && <p className="mt-2 text-xs text-amber-700">O preço especial não está menor que o preço da loja.</p>}
                    {info[b.productId] === null && <p className="mt-2 text-xs text-amber-700">Este produto está sem estoque ou desligado. A oferta só aparece quando ele voltar.</p>}
                    <div className="mt-3 flex items-center justify-between border-t border-gray-100 pt-3">
                      <Switch checked={b.enabled} onChange={enabled => patch(b.id, { enabled })} label={b.enabled ? 'Ligada' : 'Desligada'} />
                      <button type="button" onClick={() => setList(list.filter(x => x.id !== b.id))} className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"><X className="h-3.5 w-3.5" /> Tirar</button>
                    </div>
                  </li>
                );
              })}
            </ul>
            {list.length < 3 && <Button variant={list.length ? 'secondary' : 'primary'} className="mt-3" onClick={() => setPicking('new')}><Plus className="h-4 w-4" /> Adicionar oferta</Button>}
          </Card>
          <Card className="bg-gray-50/60"><p className="text-[13px] leading-relaxed text-gray-600">O preço especial vale para 1 unidade por pedido e não conta para a barra nem para o Leve 3. Se aparecer uma oferta de “mais 1 da mesma peça”, as outras ficam escondidas para não confundir.</p></Card>
        </>}
        aside={<PreviewCard note="Toque para testar. Aqui nada é comprado.">
          {views.length ? <div className="space-y-3">{views.map(b => <BumpCard key={b.id + b.product.id} b={b} variantId={checked[b.id] ?? null} onChange={x => setChecked(s => ({ ...s, [b.id]: x }))} />)}</div>
            : <p className="py-6 text-center text-[13px] text-gray-500">A oferta aparece aqui.</p>}
        </PreviewCard>} />
      <ProductPickerModal open={picking !== null} onClose={() => setPicking(null)} products={products.filter(p => p.status === 'active' && !list.some(b => b.productId === p.id && b.id !== picking))}
        selected={picking && picking !== 'new' ? [list.find(b => b.id === picking)?.productId ?? 0] : []} single title="Qual peça oferecer?" onConfirm={ids => { if (ids[0]) pick(ids[0]); }} />
      {bar}
    </>
  );
}

/* ---------- thank-you page ---------- */

export function ThanksForm({ initial, products, sample, now }: { initial: OfferSettings['thanks']; products: PickerProduct[]; sample: OfferProduct[]; now: number }) {
  const { v, set, bar } = useDraft(initial, x => saveOfferPartAction('thanks', x));
  return (
    <>
      <Layout
        main={<>
          <PowerCard on={v.enabled} onChange={enabled => set({ enabled })} title="Cupom na página de obrigado" text="Depois de pagar, a cliente ganha um cupom só dela para comprar de novo, com relógio contando o tempo." />
          <Card>
            <CardTitle>O presente</CardTitle>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Desconto"><NumberInput value={v.percent} onChange={x => set({ percent: x ?? 1 })} min={1} max={90} suffix="%" aria-label="Desconto" /></Field>
              <Field label="Vale por" hint={v.hours % 24 === 0 && v.hours > 24 ? `${v.hours / 24} dias` : undefined}><NumberInput value={v.hours} onChange={x => set({ hours: x ?? 1 })} min={1} max={1440} suffix="horas" aria-label="Validade" /></Field>
            </div>
            <div className="mt-3 space-y-3">
              <Field label="Título" htmlFor="th-t"><input id="th-t" className={inputCls} value={v.title} maxLength={80} onChange={e => set({ title: e.target.value })} /></Field>
              <Field label="Texto" htmlFor="th-x"><textarea id="th-x" className={textareaCls} value={v.text} maxLength={240} onChange={e => set({ text: e.target.value })} /></Field>
            </div>
          </Card>
          <Card>
            <CardTitle description="Aparecem embaixo do cupom. Ao tocar, a peça vai para o carrinho já com o desconto.">Quais peças mostrar?</CardTitle>
            <PickMode mode={v.mode} ids={v.productIds} products={products} onChange={set} autoText="O que combina com a compra que ela acabou de fazer" />
          </Card>
          <Card className="bg-gray-50/60"><p className="text-[13px] leading-relaxed text-gray-600">Cada pedido pago gera um código diferente, que funciona uma vez só. Ninguém consegue espalhar o cupom.</p></Card>
        </>}
        aside={<PreviewCard><div inert><ThankYouCard preview offer={{ code: 'VOLTAEXEMPLO', percent: v.percent, endsAt: new Date(now + v.hours * 3_600_000).toISOString(), title: v.title, text: v.text, items: sample.slice(0, 2) }} /></div></PreviewCard>} />
      {bar}
    </>
  );
}

/* ---------- rules (on the hub) ---------- */

export function RulesCard({ initial }: { initial: Pick<OfferSettings, 'stack' | 'couponInCart' | 'confetti'> }) {
  const { v, set, bar } = useDraft(initial, x => saveOfferPartAction('rules', x));
  const row = 'flex items-center justify-between gap-4 py-3.5 first:pt-0 last:pb-0';
  const txt = (t: string, d: string) => <div className="min-w-0"><p className="text-[13px] font-semibold text-gray-900">{t}</p><p className="text-[13px] text-gray-500">{d}</p></div>;
  return (
    <Card>
      <CardTitle>Regras do carrinho</CardTitle>
      <div className="divide-y divide-gray-100">
        <div className={row}>{txt('Somar os descontos', v.stack ? 'Promoção, barra e cupom somam. Cuidado: o desconto pode ficar muito alto.' : 'Desligado (mais seguro): a cliente ganha só o maior desconto.')}<Switch checked={v.stack} onChange={stack => set({ stack })} aria-label="Somar os descontos" /></div>
        <div className={row}>{txt('Campo de cupom no carrinho', 'A cliente digita o cupom antes de ir pagar.')}<Switch checked={v.couponInCart} onChange={couponInCart => set({ couponInCart })} aria-label="Campo de cupom no carrinho" /></div>
        <div className={row}>{txt('Confete', 'Só quando ela bate um prêmio da barra, uma vez por prêmio.')}
          <span className="flex items-center gap-3"><button type="button" className="text-xs font-medium text-[#5a1f2d] hover:underline" onClick={() => throwConfetti()}>Testar</button><Switch checked={v.confetti} onChange={confetti => set({ confetti })} aria-label="Confete" /></span></div>
      </div>
      {bar}
    </Card>
  );
}
