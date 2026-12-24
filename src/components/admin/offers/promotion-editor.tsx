'use client';
// "Leve 3 por R$ 99,90": rule, products, dates and banner, with the effect on the store's real prices.
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertTriangle, BadgePercent, CheckSquare, Copy, ExternalLink, FolderTree, Gift, Layers, LayoutGrid, Package, Search, Shirt, Trash2 } from 'lucide-react';
import { brl } from '@/lib/money';
import { deletePromotionAction, kitPreviewAction, savePromotionAction } from '@/lib/admin/actions/offers';
import { promoExamples, promoRule, promoStatus, type PriceExample, type PromotionInput } from '@/lib/admin/offer-utils';
import { KIT_DEFAULTS, kitText, pieces, promoSuggestedName, type KitConfig, type OfferProduct, type OfferSettings } from '@/lib/offers/types';
import { barState, goalDiscount } from '@/lib/offers/engine';
import { PromoCard } from '@/components/offers/OfferBits';
import { KitBox } from '@/components/offers/KitBox';
import { Badge, Card, CardTitle, Field, Layout, btn, cx, inputCls } from '../ui/basic';
import { Button, Checkbox, Switch, useRunAction } from '../ui/controls';
import { useConfirm } from '../ui/feedback';
import { MoneyInput, SingleImageField } from '../ui/editors';
import { NumberInput, RadioCards, RadioList } from '../ui/select';
import { DatePicker } from '../ui/date-picker';
import { SaveBar } from '../ui/save-bar';
import { OrderedProducts, type PickerProduct } from '../ui/product-picker';
import { PreviewCard } from './shared';

export type PromoCollection = { id: number; title: string; depth: number; isVisible: boolean; productIds: number[] };
const EMPTY: PromotionInput = { name: '', kind: 'bundle_price', qty: 3, value: 0, scope: 'products', collectionIds: [], productIds: [], maxTimes: null, bannerUrl: null, bannerMobileUrl: null, startsAt: null, endsAt: null, isActive: true, kit: KIT_DEFAULTS };

/** Products a promotion counts for (active, with a price). */
function eligibleOf(p: Pick<PromotionInput, 'scope' | 'productIds' | 'collectionIds'>, products: PickerProduct[], collections: PromoCollection[]) {
  const active = products.filter(x => x.status === 'active' && x.price != null);
  if (p.scope === 'all') return active;
  const ids = new Set(p.scope === 'products' ? p.productIds : collections.filter(c => p.collectionIds.includes(c.id)).flatMap(c => c.productIds));
  return active.filter(x => ids.has(x.id));
}

export function PromotionEditor({ initial, draft, others, offers, stats, products, collections, now }: {
  initial?: PromotionInput & { id: number };
  /** new promotion already filled in: a copy of another one, or for one product */ draft?: Partial<PromotionInput>;
  others: PromotionInput[]; offers: Pick<OfferSettings, 'bar' | 'stack'>; stats?: { orders: number; revenue: number; given: number };
  products: PickerProduct[]; collections: PromoCollection[]; now: number;
}) {
  const router = useRouter();
  const confirm = useConfirm();
  const { run, pending } = useRunAction();
  const start = initial ?? { ...EMPTY, ...draft };
  const [p, setP] = useState<PromotionInput>(start);
  const [saved, setSaved] = useState(start);
  const [named, setNamed] = useState(!!initial || !!draft?.name);
  const [pickBox, setPickBox] = useState(start.kit.productIds.length > 0);
  const [q, setQ] = useState('');
  const set = (patch: Partial<PromotionInput>) => setP(s => {
    const next = { ...s, ...patch };
    if (!named && !('name' in patch)) next.name = next.value > 0 ? promoSuggestedName(next) : '';
    return next;
  });
  const kit = p.kit;
  const setKit = (patch: Partial<KitConfig>) => setP(s => ({ ...s, kit: { ...s.kit, ...patch } }));
  const dirty = JSON.stringify(p) !== JSON.stringify(saved);

  const { scope, productIds, collectionIds } = p;
  const eligible = useMemo(() => eligibleOf({ scope, productIds, collectionIds }, products, collections), [scope, productIds, collectionIds, products, collections]);
  // other promotions that are on for some of the same products
  const clash = useMemo(() => {
    const ids = new Set(eligible.map(x => x.id));
    return others.filter(o => o.isActive && eligibleOf(o, products, collections).some(x => ids.has(x.id)));
  }, [others, eligible, products, collections]);
  const ex = useMemo(() => (p.value > 0 && (p.kind !== 'pay_less' || p.value < p.qty) ? promoExamples(p, eligible.map(x => x.price!), kit.sameProduct) : null), [p, kit.sameProduct, eligible]);
  const barCents = ex && offers.bar.enabled ? goalDiscount(barState(offers.bar, offers.bar.basis === 'pieces' ? p.qty : ex.middle.normal).reached, ex.middle.normal, Array.from({ length: p.qty }, () => ex.middle.normal / p.qty)).cents : 0;
  const promoCents = ex ? ex.middle.normal - ex.middle.pays : 0;
  const heavy = !!ex && ex.top.percent >= 35;
  const none = !!ex && ex.cheap.percent === 0;
  const st = promoStatus(p, now);

  const save = () => run(() => savePromotionAction(p), { onSuccess: id => { setSaved(p); if (!initial && id) router.replace(`/admin/ofertas/promocao/${id}/`); } });
  const shown = collections.filter(c => !q || c.title.toLowerCase().includes(q.toLowerCase()));

  return (
    <>
      <Layout
        main={<>
          <Card>
            <CardTitle description="Escolha o que a cliente ganha quando leva mais peças.">Tipo de promoção</CardTitle>
            <RadioCards value={p.kind} onChange={kind => { if (kind !== p.kind) set({ kind, value: kind === 'percent' ? 10 : kind === 'pay_less' ? Math.max(1, p.qty - 1) : 0 }); }} options={[
              { value: 'bundle_price', label: 'Preço fechado', description: 'Ex.: leve 3 por R$ 249,90', icon: Package },
              { value: 'percent', label: 'Desconto em %', description: 'Ex.: leve 3 e ganhe 15%', icon: BadgePercent },
              { value: 'pay_less', label: 'Leve mais, pague menos', description: 'Ex.: leve 3, pague 2', icon: Gift },
            ]} />
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <Field label="Quantas peças ela leva?" htmlFor="pr-qty"><NumberInput id="pr-qty" value={p.qty} onChange={v => { const qty = v ?? 0; set({ qty, ...(p.kind === 'pay_less' && p.value >= qty ? { value: Math.max(1, qty - 1) } : {}) }); }} min={2} max={20} suffix="peças" /></Field>
              {p.kind === 'bundle_price' && <Field label={`Quanto paga nas ${p.qty || 0} juntas?`} htmlFor="pr-val"><MoneyInput id="pr-val" cents={p.value || null} onChange={v => set({ value: v ?? 0 })} placeholder="Ex.: 249,90" /></Field>}
              {p.kind === 'percent' && <Field label="Quanto de desconto?" htmlFor="pr-val"><NumberInput id="pr-val" value={p.value} onChange={v => set({ value: v ?? 0 })} min={1} max={90} suffix="%" /></Field>}
              {p.kind === 'pay_less' && <Field label="Quantas peças ela paga?" htmlFor="pr-val"><NumberInput id="pr-val" value={p.value} onChange={v => set({ value: v ?? 0 })} min={1} max={Math.max(1, p.qty - 1)} suffix="peças" /></Field>}
            </div>
            {p.value > 0 && p.qty >= 2 && <p className="mt-3 rounded-lg bg-gray-50 px-3 py-2 text-[13px] text-gray-700">{promoRule(p, kit.sameProduct)}</p>}
          </Card>

          <Card>
            <CardTitle description="É aqui que você decide se a promoção é de um produto só.">Como ela junta as peças?</CardTitle>
            <RadioCards columns={2} value={kit.sameProduct ? 'same' : 'mix'} onChange={v => setKit({ sameProduct: v === 'same' })} options={[
              { value: 'same', label: 'Do mesmo produto', description: `${p.qty || 3} peças iguais. Ela pode mudar o tamanho e a cor`, icon: Shirt },
              { value: 'mix', label: 'Misturando produtos', description: 'Junta produtos diferentes no mesmo kit', icon: Layers },
            ]} />
          </Card>

          <Card>
            <CardTitle description={kit.sameProduct ? 'Pode ser um só ou vários. Cada produto conta sozinho.' : 'A cliente pode misturar as peças que você escolher aqui.'}>Em quais produtos vale?</CardTitle>
            <RadioCards value={p.scope} onChange={scope => set({ scope })} options={[
              { value: 'products', label: 'Produtos', description: 'Você escolhe um ou vários', icon: CheckSquare },
              { value: 'collections', label: 'Coleções', description: 'Entra tudo que está nelas', icon: FolderTree },
              { value: 'all', label: 'Loja toda', description: 'Todos os produtos', icon: LayoutGrid },
            ]} />
            {p.scope === 'collections' && (
              <div className="mt-4">
                {collections.length > 8 && <div className="relative mb-2"><Search className="absolute left-3 top-3 h-4 w-4 text-gray-400" /><input value={q} onChange={e => setQ(e.target.value)} className={inputCls + ' pl-9'} placeholder="Buscar coleção" aria-label="Buscar coleção" /></div>}
                <ul className="max-h-80 divide-y divide-gray-100 overflow-y-auto rounded-xl border border-gray-200">
                  {shown.map(c => {
                    const on = p.collectionIds.includes(c.id);
                    return (
                      <li key={c.id}>
                        <label className={cx('flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm', on ? 'bg-[#dcaeb5]/[.14]' : 'hover:bg-gray-50')} style={{ paddingLeft: 12 + (q ? 0 : c.depth * 20) }}>
                          <Checkbox checked={on} onChange={v => set({ collectionIds: v ? [...p.collectionIds, c.id] : p.collectionIds.filter(x => x !== c.id) })} label={c.title} />
                          <span className="min-w-0 flex-1 truncate font-medium text-gray-900">{c.title}{!c.isVisible && <span className="ml-1.5 text-xs font-normal text-gray-500">(escondida)</span>}</span>
                          <span className="text-xs text-gray-500">{c.productIds.length} {c.productIds.length === 1 ? 'produto' : 'produtos'}</span>
                        </label>
                      </li>
                    );
                  })}
                  {!shown.length && <li className="px-3 py-6 text-center text-sm text-gray-500">Nenhuma coleção com esse nome.</li>}
                </ul>
                <p className="mt-2 text-xs text-gray-500">Quer um grupo só da promoção? <Link href="/admin/colecoes/nova/" className="font-medium text-[#5a1f2d] underline">Crie uma coleção</Link> com as peças que quiser. Ela pode ficar escondida do menu.</p>
              </div>
            )}
            {p.scope === 'products' && <div className="mt-4"><OrderedProducts ids={p.productIds} onChange={productIds => set({ productIds })} products={products} emptyText="Nenhum produto escolhido ainda." /></div>}
            <p className="mt-3 text-[13px] font-medium text-gray-700">{eligible.length === 0 ? 'Nenhum produto na promoção ainda.' : `${eligible.length} ${eligible.length === 1 ? 'produto entra' : 'produtos entram'} na promoção.`}</p>
          </Card>

          <Card>
            <CardTitle description="Aparece no quadro da página do produto e na linha do desconto, no carrinho e no pedido.">Nome que a cliente lê</CardTitle>
            <input value={p.name} maxLength={60} onChange={e => { setNamed(!!e.target.value); setP(s => ({ ...s, name: e.target.value })); }} className={inputCls} placeholder="Ex.: Leve 3 por R$ 249,90" aria-label="Nome da promoção" />
          </Card>

          <Card>
            <CardTitle description="Fica embaixo do botão de comprar. Ela escolhe as peças ali mesmo e coloca tudo no carrinho de uma vez.">Quadro na página do produto</CardTitle>
            <div className="grid gap-3">
              <Field label="Título" htmlFor="kit-title"><input id="kit-title" value={kit.title} maxLength={60} onChange={e => setKit({ title: e.target.value })} className={inputCls} placeholder={p.name || 'Se deixar vazio, usa o nome da promoção'} /></Field>
              <Field label="Texto" htmlFor="kit-text"><textarea id="kit-text" rows={2} value={kit.text} maxLength={160} onChange={e => setKit({ text: e.target.value })} className={inputCls + ' h-auto py-2'} placeholder={p.value > 0 ? kitText({ ...p, sameProduct: kit.sameProduct }) : 'Se deixar vazio, a loja escreve por você'} /></Field>
            </div>
            {!kit.sameProduct && (
              <div className="mt-4 border-t border-gray-100 pt-4">
                <p className="mb-1.5 text-[13px] font-medium text-gray-700">Quais produtos aparecem para ela adicionar?</p>
                <RadioList value={pickBox ? 'pick' : 'auto'} onChange={v => { setPickBox(v === 'pick'); if (v === 'auto') setKit({ productIds: [] }); }} options={[
                  { value: 'auto', label: 'A loja escolhe', description: 'O mesmo produto em outra cor, depois os mais vendidos da promoção' },
                  { value: 'pick', label: 'Eu escolho', description: 'Você marca os produtos e arrasta para mudar a ordem' },
                ]} />
                {pickBox && <div className="mt-3"><OrderedProducts ids={kit.productIds.filter(x => eligible.some(e => e.id === x))} onChange={productIds => setKit({ productIds })} products={eligible} emptyText={eligible.length ? 'Nenhum escolhido: por enquanto a loja escolhe.' : 'Primeiro escolha em quais produtos a promoção vale.'} /></div>}
              </div>
            )}
            {!kit.sameProduct && (
              <div className="mt-4 border-t border-gray-100 pt-4">
                <p className="text-[13px] font-medium text-gray-700">Produtos que mostram só as próprias versões</p>
                <p className="mb-2 mt-0.5 text-xs leading-relaxed text-gray-500">Na página deles, o quadro traz só as cores, estampas e tamanhos do próprio produto, sem outras peças.</p>
                <OrderedProducts ids={kit.ownOnly.filter(x => eligible.some(e => e.id === x))} onChange={ownOnly => setKit({ ownOnly })} products={eligible} emptyText="Nenhum: todos mostram outras peças também." />
                {p.kind === 'bundle_price' && eligible.filter(e => kit.ownOnly.includes(e.id) && e.price != null && e.price * p.qty <= p.value).map(e => (
                  <p key={e.id} className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">{e.title}: {p.qty} peças separadas custam {brl(e.price! * p.qty)}, igual ou menos que esta promoção. O quadro fica escondido na página dela até você mudar um dos preços.</p>
                ))}
              </div>
            )}
            <div className="mt-4 grid gap-3 border-t border-gray-100 pt-4">
              <p className="text-[13px] font-medium text-gray-700">Mostrar em mais lugares?</p>
              <Switch checked={kit.onCards} onChange={onCards => setKit({ onCards })} label="Etiqueta na foto dos produtos, nas listas da loja" />
              <Switch checked={kit.inCart} onChange={inCart => setKit({ inCart })} label="Aviso no carrinho (“falta 1 peça para ganhar”)" />
              {kit.inCart && offers.bar.enabled && <p className="text-xs leading-relaxed text-amber-800">A barra de prêmios também fica no carrinho. As duas juntas podem confundir a cliente.</p>}
            </div>
          </Card>

          <Card>
            <CardTitle description="Deixe em branco para valer desde já e sem data para acabar.">Quando vale</CardTitle>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Começa em"><DatePicker value={p.startsAt} onChange={startsAt => set({ startsAt })} placeholder="Agora" aria-label="Data de início" /></Field>
              <Field label="Termina em"><DatePicker value={p.endsAt} onChange={endsAt => set({ endsAt })} placeholder="Sem data para acabar" min={p.startsAt ?? undefined} aria-label="Data de término" /></Field>
            </div>
            <div className="mt-4 border-t border-gray-100 pt-4">
              <p className="mb-1.5 text-[13px] font-medium text-gray-700">No mesmo pedido, pode ganhar</p>
              <RadioList value={p.maxTimes == null ? 'any' : 'max'} onChange={v => set({ maxTimes: v === 'any' ? null : 1 })} options={[
                { value: 'any', label: 'Quantas vezes quiser', description: p.kind === 'percent' ? 'O desconto vale para todas as peças' : `Ex.: levando ${p.qty * 2} peças, ganha duas vezes` },
                { value: 'max', label: 'Só até um limite' },
              ]} />
              {p.maxTimes != null && <div className="ml-7 mt-2 max-w-[180px]"><NumberInput value={p.maxTimes} onChange={v => set({ maxTimes: v ?? 1 })} min={1} max={100} suffix={p.maxTimes === 1 ? 'vez' : 'vezes'} aria-label="Limite por pedido" /></div>}
            </div>
          </Card>

          <Card>
            <CardTitle description="Opcional. Fica no topo da página da promoção.">Banner da promoção</CardTitle>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="No computador"><SingleImageField value={p.bannerUrl} onChange={u => set({ bannerUrl: u })} folder="offers" aspect="aspect-[1580/400]" hint="Ideal: 1580 x 400" /></Field>
              <Field label="No celular"><SingleImageField value={p.bannerMobileUrl} onChange={u => set({ bannerMobileUrl: u })} folder="offers" aspect="aspect-square" hint="Ideal: 1024 x 1024" /></Field>
            </div>
          </Card>
        </>}
        aside={<>
          <Card>
            <div className="flex items-center justify-between gap-2">
              <Switch checked={p.isActive} onChange={v => set({ isActive: v })} label={<b>{p.isActive ? 'Ligada' : 'Desligada'}</b>} />
              <Badge tone={st.tone}>{st.label}</Badge>
            </div>
            {initial && saved.isActive && st.key === 'on' && <a href={`/oferta/${initial.id}/`} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1.5 text-[13px] font-medium text-[#5a1f2d] hover:underline"><ExternalLink className="h-3.5 w-3.5" /> Abrir a página da promoção</a>}
          </Card>

          <Card className={cx(heavy && 'border-amber-300 bg-amber-50/60')}>
            <CardTitle description="Conta feita com os produtos que entram nesta promoção.">Quanto você cobra de verdade</CardTitle>
            {!ex ? <p className="text-[13px] text-gray-500">Preencha o valor e escolha os produtos para ver a conta.</p> : (
              <>
                <ul className="divide-y divide-gray-100">
                  <ExampleRow label={`${p.qty} peças mais baratas`} e={ex.cheap} />
                  <ExampleRow label={`${p.qty} peças de preço médio`} e={ex.middle} />
                  <ExampleRow label={`${p.qty} peças mais caras`} e={ex.top} />
                </ul>
                {heavy && <p className="mt-3 flex gap-2 text-[13px] font-medium leading-snug text-amber-900"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> Desconto alto: nas peças mais caras você cobra só {brl(ex.top.pays)} em vez de {brl(ex.top.normal)}. Confira se não dá prejuízo.</p>}
                {none && <p className="mt-3 text-[13px] leading-snug text-gray-600">Nas peças mais baratas a promoção não dá desconto: elas já custam menos que isso.</p>}
              </>
            )}
          </Card>

          {ex && barCents > 0 && (
            <Card>
              <CardTitle>E a barra do carrinho?</CardTitle>
              <p className="text-[13px] leading-relaxed text-gray-600">Com {pieces(p.qty)}, esta promoção dá <b className="text-gray-900">{brl(promoCents)}</b> e a barra dá <b className="text-gray-900">{brl(barCents)}</b>. {offers.stack ? 'Você ligou a soma dos descontos: a cliente ganha os dois.' : 'A cliente fica só com o maior. Os dois não somam.'}</p>
            </Card>
          )}
          {clash.length > 0 && (
            <Card>
              <CardTitle>Outra promoção nos mesmos produtos</CardTitle>
              <ul className="space-y-1 text-[13px] text-gray-900">{clash.map(o => <li key={o.id}><Link href={`/admin/ofertas/promocao/${o.id}/`} className="font-medium text-[#5a1f2d] underline">{o.name}</Link></li>)}</ul>
              <p className="mt-2 text-xs leading-relaxed text-gray-500">Na página do produto aparece a mais específica: a de produtos escolhidos vem antes da de coleção, e a da loja toda fica por último.</p>
            </Card>
          )}

          <KitPreview p={p} eligible={eligible} />
          {kit.inCart && <PreviewCard title="No carrinho"><div inert><PromoCard p={{ id: 1, name: p.name || 'Nome da promoção', qty: p.qty, have: Math.max(1, p.qty - 1), times: 0, need: 1, discountCents: 0 }} /></div></PreviewCard>}

          {stats && (
            <Card>
              <CardTitle>Resultados</CardTitle>
              <dl className="grid grid-cols-2 gap-3">
                <div><dt className="text-xs text-gray-500">Pedidos pagos</dt><dd className="text-lg font-semibold tabular-nums">{stats.orders}</dd></div>
                <div><dt className="text-xs text-gray-500">Vendas</dt><dd className="text-lg font-semibold tabular-nums">{brl(stats.revenue)}</dd></div>
                <div className="col-span-2"><dt className="text-xs text-gray-500">Desconto que você deu</dt><dd className="text-lg font-semibold tabular-nums">{brl(stats.given)}</dd></div>
              </dl>
            </Card>
          )}
        </>} />

      <div className="mt-6 flex flex-col-reverse gap-2 border-t border-gray-200 pt-5 sm:flex-row sm:justify-between">
        {initial ? (
          <Button variant="ghost" className="text-red-600 hover:bg-red-50 hover:text-red-700" onClick={async () => {
            if (await confirm({ title: `Apagar “${initial.name}”?`, message: 'Os pedidos antigos continuam com o desconto registrado. Se for só uma pausa, desligue em vez de apagar.', confirmLabel: 'Apagar', danger: true }))
              run(() => deletePromotionAction(initial.id), { onSuccess: () => router.push('/admin/ofertas/') });
          }}><Trash2 className="h-4 w-4" /> Apagar promoção</Button>
        ) : <span />}
        {initial && <Link href={`/admin/ofertas/promocao/nova/?copiar=${initial.id}`} className={btn('secondary') + ' sm:ml-auto'}><Copy className="h-4 w-4" /> Fazer uma cópia</Link>}
        <Button variant="primary" loading={pending} disabled={!!initial && !dirty} onClick={save}>{initial ? 'Salvar' : 'Criar promoção'}</Button>
      </div>
      {initial && <SaveBar dirty={dirty} saving={pending} onSave={save} onDiscard={() => setP(saved)} />}
    </>
  );
}

/** The real box, with real pieces: it can be tapped, but nothing goes to a cart. */
function KitPreview({ p, eligible }: { p: PromotionInput; eligible: PickerProduct[] }) {
  const { kit } = p;
  const chosen = kit.productIds.filter(x => eligible.some(e => e.id === x));
  const box = kit.sameProduct ? [] : chosen.length ? chosen : eligible.slice(0, 12).map(x => x.id);
  // the page shown is the first product in stock
  const key = eligible.length ? `${eligible.slice(0, 12).map(x => x.id).join(',')}|${box.join(',')}` : '';
  const [data, setData] = useState<{ key: string; list: OfferProduct[] } | null>(null);
  useEffect(() => {
    if (!key) return;
    let on = true;
    const t = setTimeout(() => { const [pages, more] = key.split('|').map(x => x.split(',').filter(Boolean).map(Number)); kitPreviewAction({ pages, more }).then(r => { if (on && r.ok) setData({ key, list: r.data ?? [] }); }).catch(() => {}); }, 350);
    return () => { on = false; clearTimeout(t); };
  }, [key]);
  const main = data?.list.find(x => eligible.some(e => e.id === x.id));
  const ready = p.value > 0 && p.qty >= 2 && p.qty <= 20 && !!main;
  return (
    <PreviewCard title="Na página do produto" note={ready ? 'Toque para testar. Aqui nada vai para o carrinho.' : undefined}>
      {!ready ? <p className="py-6 text-center text-[13px] text-black/60">{!key ? 'Escolha os produtos para ver o quadro.' : !(p.value > 0) ? 'Preencha o valor para ver o quadro.' : data?.key === key ? eligible.length === 1 ? 'Este produto está sem estoque.' : 'Estes produtos estão sem estoque.' : 'Carregando…'}</p> : (
        <div className="-mt-6">
          <KitBox key={`${p.qty}-${kit.sameProduct}-${main.id}`} preview product={main} current={main.variants[0]} own={main.variants}
            kit={{ id: 0, name: p.name, title: kit.title || p.name || 'Nome da promoção', text: kit.text || kitText({ ...p, sameProduct: kit.sameProduct }), kind: p.kind, qty: p.qty, value: p.value, maxTimes: p.maxTimes, sameProduct: kit.sameProduct, endsAt: p.endsAt ? `${p.endsAt}T23:59:00-03:00` : null, countIds: null, products: kit.ownOnly.includes(main.id) ? [main] : box.flatMap(i => data!.list.filter(x => x.id === i)) }} />
        </div>
      )}
    </PreviewCard>
  );
}

function ExampleRow({ label, e }: { label: string; e: PriceExample }) {
  return (
    <li className="flex items-baseline justify-between gap-3 py-2 text-[13px]">
      <span className="text-gray-600">{label}</span>
      <span className="shrink-0 text-right tabular-nums"><s className="mr-1.5 text-xs text-gray-400">{e.pays < e.normal ? brl(e.normal) : ''}</s><b className="text-gray-900">{brl(e.pays)}</b><span className={cx('ml-1.5 text-xs font-semibold', e.percent >= 35 ? 'text-amber-700' : 'text-emerald-700')}>{e.percent ? `−${e.percent}%` : 'sem desconto'}</span></span>
    </li>
  );
}
