'use client';
// Product editor, Shopify-like: details, photos, price, stock and variations on the left; status, collections, Google on the right.
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import { Archive, Check, Copy, Eye, EyeOff, Plus, Search, Trash2, X } from 'lucide-react';
import { deleteProductsAction, duplicateProductAction, saveProductAction, type ProductInput } from '@/lib/admin/actions/products';
import type { CollectionChoice } from '@/lib/admin/catalog/queries';
import { slugify } from '@/lib/admin/format';
import { brl, discountPercent } from '@/lib/money';
import { Badge, btn, cx, inputCls } from '../ui/basic';
import { Button, Checkbox, useRunAction } from '../ui/controls';
import { useConfirm, useToast } from '../ui/feedback';
import { ChipsInput, MoneyInput, RichText } from '../ui/editors';
import { EditorHeader, FormField, Section } from './editor-header';
import { ProductMedia, type MediaImage } from './product-media';
import { ProductVideoField } from './product-video';
import { OrderedProducts, type PickerProduct } from '../ui/product-picker';
import { OptionsEditor, VariantsTable, cartesian, vkey, type Option, type Variant } from './product-variants';
import { PreviewDock, useDockPadding } from './preview';
import { SaveBar, useUnsavedGuard } from './save-bar';
import { SeoCard } from './seo';
import { Stepper } from './products-list';
import { MiniThumb, Pill, StatusPill } from './ui';

export type EditorProduct = Omit<ProductInput, 'images' | 'options'> & { images: MediaImage[]; options: Option[] };
const stripHtml = (h: string) => h.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const EMPTY_VARIANT: Variant = { optionValues: [], sku: null, priceCents: 0, compareAtCents: null, stock: 0, trackStock: true, weightGrams: null, imageUrl: null };

export function ProductEditor({ initial, collections, products, storeName, offers = [] }: { /** promotions this product takes part in */ offers?: { id: number; name: string; on: boolean; where: string }[]; initial: EditorProduct; collections: CollectionChoice[]; products: PickerProduct[]; storeName: string }) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const { run, pending } = useRunAction();
  const extra = useRunAction();
  const [saved, setSaved] = useState(initial);
  const [p, setP] = useState<EditorProduct>(initial);
  const [handleTouched, setHandleTouched] = useState(!!initial.id);
  const [errors, setErrors] = useState<{ title?: string; price?: string }>({});
  const [preview, setPreview] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const isNew = !saved.id;
  const dirty = JSON.stringify(p) !== JSON.stringify(saved);
  // after a save the server sends fresh data (new image/variant ids): take it when nothing is being edited
  const [lastInitial, setLastInitial] = useState(initial);
  if (initial !== lastInitial) { setLastInitial(initial); if (!dirty && initial.id) { setSaved(initial); setP(initial); } }
  useUnsavedGuard(dirty);
  const dockPad = useDockPadding(preview);
  const set = <K extends keyof EditorProduct>(k: K, v: EditorProduct[K]) => setP(s => ({ ...s, [k]: v }));
  const hasOptions = p.options.some(o => o.name.trim() && o.values.length);
  const single = p.variants[0] ?? EMPTY_VARIANT;
  const liveUrl = saved.id && saved.status === 'active' ? `/produtos/${saved.handle}/` : null;

  // keep variants in sync with options (keeps price/stock of combinations that still exist)
  function setOptions(options: Option[]) {
    setP(s => {
      const combos = cartesian(options);
      const byKey = new Map(s.variants.map(v => [vkey(v.optionValues), v]));
      const base = s.variants[0];
      const usable = options.filter(o => o.name.trim() && o.values.length);
      const variants: Variant[] = combos.map(vals => {
        const found = byKey.get(vkey(vals));
        if (found) return found;
        const prefix = s.variants.find(v => v.optionValues.length && vals.slice(0, v.optionValues.length).join('\u0001') === vkey(v.optionValues));
        const src = prefix ?? base;
        return { optionValues: vals, sku: null, priceCents: src?.priceCents ?? 0, compareAtCents: src?.compareAtCents ?? null, stock: 0, trackStock: src?.trackStock ?? true, weightGrams: src?.weightGrams ?? null, imageUrl: src?.imageUrl ?? null };
      });
      return { ...s, options, variants: usable.length ? variants : [s.variants.find(v => v.optionValues.length === 0) ?? { ...(base ?? EMPTY_VARIANT), id: base?.id, optionValues: [] }] };
    });
  }
  const setVariant = (i: number, patch: Partial<Variant>) => setP(s => ({ ...s, variants: s.variants.map((v, j) => (j === i ? { ...v, ...patch } : v)) }));
  const setAll = (patch: Partial<Variant>) => setP(s => ({ ...s, variants: s.variants.map(v => ({ ...v, ...patch })) }));

  function save() {
    const e: typeof errors = {};
    if (!p.title.trim()) e.title = 'Escreva o nome do produto.';
    if (p.variants.every(v => !v.priceCents)) e.price = 'Coloque o preço do produto.';
    setErrors(e);
    if (e.title || e.price) { toast.error(e.title ?? e.price!); document.getElementById(e.title ? 'p-title' : 'p-price')?.focus(); return; }
    const usable = p.options.filter(o => o.name.trim() && o.values.length);
    const payload: ProductInput = {
      ...p,
      handle: p.handle || slugify(p.title),
      options: usable.map(o => ({ name: o.name.trim(), values: o.values })),
      images: p.images.map(({ id, url, alt, width, height }) => ({ id, url, alt, width, height })),
      variants: p.variants.map(v => ({ ...v, imageUrl: v.imageUrl && p.images.some(i => i.url === v.imageUrl) ? v.imageUrl : null })),
    };
    run(() => saveProductAction(payload), {
      onSuccess: id => {
        const next = { ...p, id: id ?? p.id, handle: payload.handle };
        setSaved(next); setP(next);
        setReloadKey(k => k + 1);
        if (!p.id && id) router.replace(`/admin/produtos/${id}/`);
        else router.refresh(); // brings the new image/variant ids (taken above once nothing is dirty)
      },
    });
  }
  function discard() {
    setP(saved);
    setErrors({});
    if (isNew) router.push('/admin/produtos/');
  }

  const stockTotal = p.variants.filter(v => v.trackStock).reduce((s, v) => s + Math.max(0, v.stock), 0);
  const off = discountPercent(single.priceCents, single.compareAtCents);

  return (
    <div className="transition-[padding] duration-300" style={dockPad ? { paddingRight: dockPad } : undefined}>
      <EditorHeader back="/admin/produtos/" backLabel="Voltar para Produtos" title={isNew ? 'Adicionar produto' : saved.title}
        subtitle={isNew ? 'Preencha nome, fotos e preço, e clique em Salvar.' : `${p.variants.length > 1 ? `${p.variants.length} variações · ` : ''}${stockTotal} em estoque`}
        badge={!isNew && <StatusPill status={saved.status} />}
        liveUrl={liveUrl} preview={preview} onPreview={() => setPreview(v => !v)} />

      <div className={cx('grid grid-cols-1 gap-4 lg:gap-5', dockPad ? '2xl:grid-cols-[minmax(0,1fr)_300px]' : 'lg:grid-cols-[minmax(0,1fr)_320px]')}>
        <div className="min-w-0 space-y-4 lg:space-y-5">
          <Section title="Nome e descrição">
            <div className="space-y-5">
              <FormField label="Nome do produto" htmlFor="p-title" help="Como a cliente vai ver na loja." error={errors.title && !p.title.trim() ? errors.title : undefined}>
                <input id="p-title" value={p.title} autoFocus={isNew} placeholder="Ex.: Vestido Midi Linho Preto"
                  onChange={e => { const t = e.target.value; setP(s => ({ ...s, title: t, ...(handleTouched ? {} : { handle: slugify(t) }) })); }}
                  className={cx(inputCls, '!h-12 text-base', errors.title && !p.title.trim() && '!border-red-400 ring-2 ring-red-100')} />
              </FormField>
              <FormField label="Descrição" help="Conte do tecido, do caimento, das medidas. Isso ajuda a vender.">
                <RichText value={p.descriptionHtml} onChange={v => set('descriptionHtml', v)} placeholder="Ex.: Vestido midi em linho, com alças finas e fenda lateral…" />
              </FormField>
            </div>
          </Section>

          <Section title="Fotos" help="Fotos boas vendem mais. Coloque a melhor primeiro.">
            <ProductMedia images={p.images} onChange={imgs => set('images', imgs)} />
          </Section>

          <Section title="Vídeo" help="Opcional. Aparece depois das fotos. Um vídeo curto da peça no corpo ajuda muito.">
            <ProductVideoField value={p.videoUrl} onChange={v => set('videoUrl', v)} />
          </Section>

          {!hasOptions && (
            <Section title="Preço">
              <div className="grid gap-3 sm:grid-cols-2">
                <FormField label="Preço" htmlFor="p-price" help="O que a cliente paga." error={errors.price && !single.priceCents ? errors.price : undefined}>
                  <MoneyInput id="p-price" cents={single.priceCents || null} onChange={c => setVariant(0, { priceCents: c ?? 0 })} className="[&_input]:!h-12 [&_input]:text-base" placeholder="0,00" />
                </FormField>
                <FormField label="Preço antes (riscado)" htmlFor="p-compare" help="Opcional. Mostra o desconto na loja.">
                  <MoneyInput id="p-compare" cents={single.compareAtCents} onChange={c => setVariant(0, { compareAtCents: c })} className="[&_input]:!h-12 [&_input]:text-base" placeholder="Ex.: 199,90" />
                </FormField>
              </div>
              <PriceBadge price={single.priceCents} compare={single.compareAtCents} off={off} />
            </Section>
          )}

          {!hasOptions && (
            <Section title="Estoque" help="Quantas peças você tem para vender.">
              <div className="flex flex-wrap items-center gap-4">
                {single.trackStock
                  ? <Stepper value={Math.max(0, single.stock)} onChange={n => setVariant(0, { stock: n })} label="Quantidade em estoque" />
                  : <Pill tone="blue">Vende sem limite</Pill>}
                <label className="flex cursor-pointer items-center gap-2.5 text-sm text-gray-700">
                  <Checkbox checked={!single.trackStock} onChange={c => setVariant(0, { trackStock: !c })} />
                  Vender mesmo sem estoque (sob encomenda)
                </label>
              </div>
              {single.trackStock && single.stock <= 0 && <p className="mt-2 text-[13px] font-medium text-red-600">Com estoque zero, o produto aparece como esgotado.</p>}
              <div className="mt-4 max-w-xs">
                <FormField label="Código do produto (opcional)" htmlFor="p-sku" help="SKU: só se você usa códigos de controle.">
                  <input id="p-sku" value={single.sku ?? ''} onChange={e => setVariant(0, { sku: e.target.value || null })} className={inputCls + ' font-mono text-sm'} />
                </FormField>
              </div>
            </Section>
          )}

          <Section title="Variações" help={hasOptions ? 'Cada combinação tem seu preço e estoque.' : 'O produto tem tamanhos ou cores? Adicione aqui.'}>
            <OptionsEditor options={p.options} onChange={setOptions} />
            {hasOptions && <div className="mt-5"><VariantsTable variants={p.variants} images={p.images} onChange={setVariant} onBulk={setAll} /></div>}
          </Section>

          <Section title="Compre o look" help="Escolha até 4 peças que combinam. A cliente compra tudo com um botão, na página deste produto.">
            <OrderedProducts ids={p.lookIds} onChange={v => { if (v.length > 4) toast.error('Escolha até 4 peças.'); set('lookIds', v.slice(0, 4)); }} products={products} emptyText="Nenhuma peça escolhida." />
          </Section>

          <Section title="Peso e tamanho da embalagem" help="Para calcular o frete. Se deixar vazio, usamos 300 g e caixa de 30×25×4 cm.">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {([['weightGrams', 'Peso', 'g'], ['lengthCm', 'Comprimento', 'cm'], ['widthCm', 'Largura', 'cm'], ['heightCm', 'Altura', 'cm']] as const).map(([k, label, unit]) => (
                <FormField key={k} label={label} htmlFor={`p-${k}`}>
                  <div className="relative">
                    <input id={`p-${k}`} inputMode="numeric" value={p[k] ?? ''} onChange={e => { const n = e.target.value.replace(/\D/g, ''); set(k, n ? Math.min(1_000_000, Number(n)) : null); }} className={inputCls + ' pr-9'} />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400">{unit}</span>
                  </div>
                </FormField>
              ))}
            </div>
          </Section>
        </div>

        <div className="min-w-0 space-y-4 lg:space-y-5">
          <Section title="Aparece na loja?">
            <StatusChoice value={p.status} onChange={v => set('status', v)} />
          </Section>

          <Section title="Coleções" help="Em quais categorias do menu este produto aparece.">
            <CollectionsPicker all={collections} value={p.collectionIds} onChange={v => set('collectionIds', v)} />
          </Section>

          {initial.id && (
            <Section title="Promoções" help="“Leve 3 por…” que aparece na página deste produto.">
              {offers.length > 0 && (
                <ul className="mb-3 divide-y divide-gray-100 rounded-lg border border-gray-200">
                  {offers.map(o => <li key={o.id}><Link href={`/admin/ofertas/promocao/${o.id}/`} className="flex items-center justify-between gap-2 px-3 py-2.5 text-[13px] hover:bg-gray-50"><span className="min-w-0"><b className="block truncate font-medium text-gray-900">{o.name}</b><span className="text-xs text-gray-500">{o.where}</span></span><Badge tone={o.on ? 'green' : 'gray'}>{o.on ? 'Ligada' : 'Desligada'}</Badge></Link></li>)}
                </ul>
              )}
              <Link href={`/admin/ofertas/promocao/nova/?produto=${initial.id}`} className={btn('secondary', 'sm')}><Plus className="h-4 w-4" /> Criar oferta só deste produto</Link>
            </Section>
          )}

          <Section title="Palavras para a busca" help="Ajudam a cliente a achar o produto na busca da loja. Opcional.">
            <ChipsInput value={p.tags} onChange={v => set('tags', v)} placeholder="Ex.: linho, verão" lower />
            <div className="mt-4">
              <FormField label="Marca (opcional)" htmlFor="p-vendor">
                <input id="p-vendor" value={p.vendor ?? ''} onChange={e => set('vendor', e.target.value || null)} className={inputCls} placeholder="Ex.: Zalie Moda" />
              </FormField>
            </div>
          </Section>

          <SeoCard storeName={storeName} seoTitle={p.seoTitle} seoDescription={p.seoDescription} handle={p.handle}
            fallbackTitle={p.title} fallbackDescription={stripHtml(p.descriptionHtml).slice(0, 160)} pathPrefix="/produtos/"
            onChange={patch => { if (patch.handle !== undefined) setHandleTouched(true); setP(s => ({ ...s, ...patch })); }} />

          {!isNew && (
            <div className="space-y-1">
              <button type="button" disabled={extra.pending} onClick={() => extra.run(() => duplicateProductAction(saved.id!), { onSuccess: id => id && router.push(`/admin/produtos/${id}/`) })}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl text-sm font-medium text-gray-700 transition hover:bg-gray-100 disabled:opacity-50">
                <Copy className="h-4 w-4" /> Fazer uma cópia deste produto
              </button>
              <button type="button" disabled={extra.pending} onClick={async () => {
                if (await confirm({ title: 'Apagar este produto?', message: 'Ele some da loja e do painel para sempre. Pedidos antigos continuam com o nome e o preço. Se puder precisar depois, escolha “Arquivado”.', confirmLabel: 'Apagar produto', danger: true }))
                  extra.run(() => deleteProductsAction([saved.id!]), { onSuccess: () => { setSaved(p); router.push('/admin/produtos/'); } });
              }} className="flex h-11 w-full items-center justify-center gap-2 rounded-xl text-sm font-medium text-red-600 transition hover:bg-red-50 disabled:opacity-50">
                <Trash2 className="h-4 w-4" /> Apagar produto
              </button>
            </div>
          )}
        </div>
      </div>

      <SaveBar show={dirty || isNew} saving={pending} onSave={save} onDiscard={discard}
        message={isNew ? 'Produto novo, ainda não salvo' : 'Você mudou coisas e ainda não salvou'} saveLabel="Salvar" discardLabel={isNew ? 'Cancelar' : 'Desfazer'} />

      <PreviewDock open={preview} onClose={() => setPreview(false)} url={liveUrl} reloadKey={reloadKey}
        unavailable={isNew ? 'Salve o produto para ver como ele fica na loja.' : 'O produto está escondido da loja. Escolha “À venda” e salve para ver a prévia.'}
        note={dirty ? <span className="font-medium text-amber-700">Clique em Salvar para ver suas mudanças aqui.</span> : 'É exatamente assim que a cliente vê. Atualiza sozinha quando você salva.'} />
    </div>
  );
}

function PriceBadge({ price, compare, off }: { price: number; compare: number | null; off: number }) {
  if (compare != null && compare > 0 && compare <= price) return <p className="mt-3 text-[13px] font-medium text-orange-600">O preço antes precisa ser maior que o preço, senão não aparece riscado.</p>;
  if (!price) return null;
  return (
    <div className="mt-4 flex items-center gap-3 rounded-xl bg-gray-50 px-4 py-3">
      <span className="text-xs text-gray-500">Na loja fica:</span>
      {off > 0 && <span className="text-sm text-gray-400 line-through tabular-nums">{brl(compare!)}</span>}
      <span className="text-lg font-semibold tabular-nums text-gray-900">{brl(price)}</span>
      {off > 0 && <span className="rounded-full bg-[#f29fce]/30 px-2 py-0.5 text-xs font-bold text-[#a3326f]">-{off}%</span>}
    </div>
  );
}

const STATUS_CHOICES = [
  { value: 'active', label: 'À venda', text: 'Aparece na loja e pode ser comprado.', icon: Eye, tone: 'text-emerald-600 bg-emerald-50' },
  { value: 'draft', label: 'Escondido', text: 'Só você vê. Bom para ir preparando.', icon: EyeOff, tone: 'text-gray-600 bg-gray-100' },
  { value: 'archived', label: 'Arquivado', text: 'Guardado. Não aparece em lugar nenhum.', icon: Archive, tone: 'text-orange-600 bg-orange-50' },
] as const;

function StatusChoice({ value, onChange }: { value: EditorProduct['status']; onChange: (v: EditorProduct['status']) => void }) {
  return (
    <div role="radiogroup" aria-label="Situação do produto" className="space-y-2">
      {STATUS_CHOICES.map(o => {
        const on = value === o.value;
        return (
          <button key={o.value} type="button" role="radio" aria-checked={on} onClick={() => onChange(o.value)}
            className={cx('flex w-full items-center gap-3 rounded-xl border p-3 text-left transition', on ? 'border-[#7a2e3f] bg-[#dcaeb5]/10 ring-1 ring-[#7a2e3f]' : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50')}>
            <span className={cx('grid h-9 w-9 shrink-0 place-items-center rounded-full', o.tone)}><o.icon className="h-[18px] w-[18px]" /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-medium text-gray-900">{o.label}</span>
              <span className="block text-xs text-gray-500">{o.text}</span>
            </span>
            <span className={cx('grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 transition', on ? 'border-[#7a2e3f] bg-[#7a2e3f] text-white' : 'border-gray-300')}>
              {on && <Check className="h-3 w-3" strokeWidth={3} />}
            </span>
          </button>
        );
      })}
    </div>
  );
}

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function CollectionsPicker({ all, value, onChange }: { all: CollectionChoice[]; value: number[]; onChange: (v: number[]) => void }) {
  const [q, setQ] = useState('');
  const list = useMemo(() => all.filter(c => !q || norm(c.title).includes(norm(q))), [all, q]);
  const toggle = (id: number) => onChange(value.includes(id) ? value.filter(x => x !== id) : [...value, id]);
  return (
    <div>
      <AnimatePresence initial={false}>
        {value.length > 0 && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="mb-3 flex flex-wrap gap-1.5">
              {value.map(id => { const c = all.find(x => x.id === id); return c && (
                <span key={id} className="inline-flex items-center gap-1.5 rounded-full bg-[#dcaeb5]/30 py-1 pl-1 pr-1.5 text-xs font-medium text-[#5a1f2d]">
                  <MiniThumb src={c.image} className="!h-5 !w-5 rounded-full" />
                  {c.title}
                  <button type="button" onClick={() => toggle(id)} className="rounded-full p-0.5 hover:bg-[#dcaeb5]/60" aria-label={`Tirar de ${c.title}`}><X className="h-3 w-3" /></button>
                </span>
              ); })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <div className="relative mb-2">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Procurar coleção" aria-label="Procurar coleção" className={inputCls + ' !h-9 pl-8 text-[13px]'} />
      </div>
      <ul className="max-h-64 space-y-0.5 overflow-y-auto overscroll-contain rounded-xl border border-gray-100 p-1">
        {list.map(c => {
          const on = value.includes(c.id);
          return (
            <li key={c.id}>
              <button type="button" onClick={() => toggle(c.id)} style={{ paddingLeft: 6 + c.depth * 18 }}
                className={cx('flex w-full items-center gap-2.5 rounded-lg py-1.5 pr-2 text-left text-sm transition', on ? 'bg-[#dcaeb5]/15' : 'hover:bg-gray-50')}>
                <Checkbox checked={on} onChange={() => {}} className="pointer-events-none" />
                <MiniThumb src={c.image} />
                <span className={cx('min-w-0 flex-1 truncate', c.depth === 0 ? 'font-medium text-gray-900' : 'text-gray-700')}>{c.title}</span>
              </button>
            </li>
          );
        })}
        {list.length === 0 && <li className="py-4 text-center text-xs text-gray-500">Nenhuma coleção com esse nome.</li>}
      </ul>
    </div>
  );
}
