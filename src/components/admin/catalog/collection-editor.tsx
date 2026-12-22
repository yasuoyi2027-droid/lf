'use client';
// Collection editor, laid out like Shopify: title/description + products on the left; publishing, image, parent and Google on the right.
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowDownToLine, ArrowUpToLine, ArrowUpDown, Eye, EyeOff, FolderTree, GripVertical, PackagePlus, Search, Trash2, X } from 'lucide-react';
import { brl } from '@/lib/money';
import { deleteCollectionAction } from '@/lib/admin/actions/collections';
import { saveCollectionAction } from '@/lib/admin/catalog/actions';
import { COLLECTION_SORTS, isSoldOut, sortForStore, type CollectionSort } from '@/lib/admin/catalog/sort';
import type { CatalogProduct, CollectionChoice, CollectionRow } from '@/lib/admin/catalog/queries';
import { slugify } from '@/lib/admin/format';
import { cx, inputCls } from '../ui/basic';
import { Button, Checkbox, Switch, useRunAction } from '../ui/controls';
import { useConfirm, useToast } from '../ui/feedback';
import { RichText, SingleImageField } from '../ui/editors';
import { EditorHeader, FormField, Section } from './editor-header';
import { ProductPicker } from './product-picker';
import { PreviewDock, useDockPadding } from './preview';
import { SaveBar, useUnsavedGuard } from './save-bar';
import { SeoCard } from './seo';
import { useSortable } from './sortable';
import { Pill, Select, StatusPill, StockBadge, Thumb } from './ui';

export type CollectionState = {
  id?: number; title: string; handle: string; descriptionHtml: string; parentId: number | null; imageUrl: string | null;
  bannerUrl: string | null; bannerMobileUrl: string | null; bannerLink: string | null;
  seoTitle: string | null; seoDescription: string | null; sort: CollectionSort; isVisible: boolean; productIds: number[];
};

const stripHtml = (h: string) => h.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

export function CollectionEditor({ initial, tree, products, choices, storeName, hasChildren }: {
  initial: CollectionState; tree: CollectionRow[]; products: CatalogProduct[]; choices: CollectionChoice[]; storeName: string; hasChildren: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const { run, pending } = useRunAction();
  const del = useRunAction();
  const [saved, setSaved] = useState(initial);
  const [c, setC] = useState(initial);
  const [handleTouched, setHandleTouched] = useState(!!initial.id);
  const [titleError, setTitleError] = useState(false);
  const [preview, setPreview] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const isNew = !saved.id;
  const dirty = JSON.stringify(c) !== JSON.stringify(saved);
  useUnsavedGuard(dirty);
  const dockPad = useDockPadding(preview);
  const set = (patch: Partial<CollectionState>) => setC(s => ({ ...s, ...patch }));

  const byId = useMemo(() => new Map(tree.map(t => [t.id, t])), [tree]);
  const ancestorsVisible = (parentId: number | null) => {
    for (let p = parentId, n = 0; p != null && n < 10; n++) { const r = byId.get(p); if (!r) break; if (!r.isVisible) return false; p = r.parentId; }
    return true;
  };
  const prefix = (parentId: number | null) => (parentId ? (byId.get(parentId)?.path ?? '/') : '/');
  // the preview and "Ver na loja" use what is SAVED (what customers see now)
  const liveUrl = saved.id ? prefix(saved.parentId) + saved.handle + '/' : null;
  const liveShown = !!saved.id && saved.isVisible && ancestorsVisible(saved.parentId);
  const activeCount = c.productIds.filter(id => products.find(p => p.id === id)?.status === 'active').length;

  const state = !c.isVisible
    ? { tone: 'gray' as const, label: 'Escondida', text: 'Ninguém vê esta coleção na loja.' }
    : !ancestorsVisible(c.parentId)
      ? { tone: 'orange' as const, label: 'Escondida', text: 'A coleção de cima está escondida, então esta também não aparece.' }
      : activeCount === 0 && !hasChildren
        ? { tone: 'orange' as const, label: 'Sem produtos', text: 'Ela ainda não aparece no menu porque não tem nenhum produto à venda.' }
        : { tone: 'green' as const, label: 'Na loja', text: 'As clientes veem esta coleção no menu da loja.' };

  function save() {
    if (!c.title.trim()) { setTitleError(true); toast.error('Escreva o nome da coleção.'); document.getElementById('c-title')?.focus(); return; }
    const payload = { ...c, handle: c.handle || slugify(c.title) };
    run(() => saveCollectionAction(payload), {
      onSuccess: id => {
        const next = { ...payload, id: id ?? c.id };
        setSaved(next); setC(next);
        setReloadKey(k => k + 1);
        if (!c.id && id) router.replace(`/admin/colecoes/${id}/`);
      },
    });
  }
  function discard() {
    setC(saved);
    setTitleError(false);
    if (isNew) router.push('/admin/colecoes/');
  }

  const parentOptions = [
    { value: null as number | null, label: 'Nenhuma: fica no menu principal' },
    ...choices.filter(o => o.id !== c.id && !isDescendant(tree, o.id, c.id)).map(o => ({ value: o.id as number | null, label: o.title, depth: o.depth, image: o.image })),
  ];

  return (
    <div className="transition-[padding] duration-300" style={dockPad ? { paddingRight: dockPad } : undefined}>
      <EditorHeader back="/admin/colecoes/" backLabel="Voltar para Coleções" title={isNew ? 'Criar coleção' : saved.title}
        subtitle={isNew ? 'Dê um nome, escolha os produtos e clique em Salvar.' : `${c.productIds.length} produto${c.productIds.length === 1 ? '' : 's'}`}
        badge={!isNew && <Pill tone={state.tone} dot>{state.label}</Pill>}
        liveUrl={liveShown ? liveUrl : null} preview={preview} onPreview={() => setPreview(p => !p)} />

      <div className={cx('grid grid-cols-1 gap-4 lg:gap-5', dockPad ? '2xl:grid-cols-[minmax(0,1fr)_300px]' : 'lg:grid-cols-[minmax(0,1fr)_320px]')}>
        <div className="min-w-0 space-y-4 lg:space-y-5">
          <Section title="Nome e descrição">
            <div className="space-y-5">
              <FormField label="Nome da coleção" htmlFor="c-title" help="É o nome que aparece no menu da loja." error={titleError && !c.title.trim() ? 'Escreva o nome da coleção.' : undefined}>
                <input id="c-title" value={c.title} placeholder="Ex.: Vestidos" autoFocus={isNew}
                  onChange={e => { set({ title: e.target.value, ...(handleTouched ? {} : { handle: slugify(e.target.value) }) }); setTitleError(false); }}
                  className={cx(inputCls, '!h-12 text-base', titleError && !c.title.trim() && '!border-red-400 ring-2 ring-red-100')} />
              </FormField>
              <FormField label="Descrição (opcional)" help="Um textinho que aparece no topo da página da coleção.">
                <RichText value={c.descriptionHtml} onChange={v => set({ descriptionHtml: v })} minHeight={110} placeholder="Ex.: Vestidos leves para o verão, do P ao GG." />
              </FormField>
            </div>
          </Section>

          <ProductsCard c={c} set={set} products={products} choices={choices} hasChildren={hasChildren} />
        </div>

        <div className="min-w-0 space-y-4 lg:space-y-5">
          <Section title="Aparece na loja?" help="Desligue para esconder a coleção das clientes.">
            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-gray-200 p-3.5">
              <span className="flex items-center gap-3">
                <span className={cx('grid h-9 w-9 place-items-center rounded-full', c.isVisible ? 'bg-emerald-50 text-emerald-600' : 'bg-gray-100 text-gray-500')}>
                  {c.isVisible ? <Eye className="h-[18px] w-[18px]" /> : <EyeOff className="h-[18px] w-[18px]" />}
                </span>
                <span className="text-[15px] font-medium text-gray-900">{c.isVisible ? 'Sim, mostrar' : 'Não, esconder'}</span>
              </span>
              <Switch checked={c.isVisible} onChange={v => set({ isVisible: v })} />
            </label>
            <p className={cx('mt-3 rounded-lg px-3 py-2 text-[13px] leading-snug',
              state.tone === 'green' ? 'bg-emerald-50 text-emerald-800' : state.tone === 'orange' ? 'bg-orange-50 text-orange-800' : 'bg-gray-100 text-gray-600')}>
              {state.text}
            </p>
          </Section>

          <Section title="Imagem da coleção" help="Opcional. Sem imagem, usamos as fotos dos produtos.">
            <SingleImageField value={c.imageUrl} onChange={u => set({ imageUrl: u })} folder="collections" aspect="aspect-[4/3]" />
          </Section>

          <Section title="Banner da coleção" help="Opcional. Aparece grande no topo da página, em cima dos produtos.">
            <div className="space-y-4">
              <div>
                <p className="mb-1.5 text-[13px] font-medium text-gray-700">No computador</p>
                <SingleImageField value={c.bannerUrl} onChange={u => set({ bannerUrl: u })} folder="collections" aspect="aspect-[1580/400]" hint="Ideal: 1580 x 400" />
              </div>
              <div>
                <p className="mb-1.5 text-[13px] font-medium text-gray-700">No celular</p>
                <SingleImageField value={c.bannerMobileUrl} onChange={u => set({ bannerMobileUrl: u })} folder="collections" aspect="aspect-square" hint="Ideal: 1024 x 1024" />
                {!c.bannerMobileUrl && c.bannerUrl && <p className="mt-1.5 text-xs text-gray-500">Sem esta imagem, o celular usa a do computador.</p>}
              </div>
              {(c.bannerUrl || c.bannerMobileUrl) && (
                <div>
                  <label htmlFor="col-banner-link" className="mb-1.5 block text-[13px] font-medium text-gray-700">Ao tocar, abre (opcional)</label>
                  <input id="col-banner-link" className={inputCls} value={c.bannerLink ?? ''} onChange={e => set({ bannerLink: e.target.value || null })} placeholder="/peca-unica/ ou https://…" />
                </div>
              )}
            </div>
          </Section>

          <Section title="Fica dentro de qual coleção?" help="Ex.: “Vestidos” dentro de “Peça única”. Deixe “Nenhuma” para ficar no menu principal.">
            <Select<number | null> value={c.parentId} onChange={v => set({ parentId: v })} options={parentOptions} searchable label="Coleção de cima"
              icon={<FolderTree className="h-4 w-4 shrink-0 text-gray-400" />} />
          </Section>

          <SeoCard storeName={storeName} seoTitle={c.seoTitle} seoDescription={c.seoDescription} handle={c.handle}
            fallbackTitle={c.title} fallbackDescription={stripHtml(c.descriptionHtml).slice(0, 160)} pathPrefix={prefix(c.parentId)}
            onChange={p => { if (p.handle !== undefined) setHandleTouched(true); set(p); }} />

          {!isNew && (
            <button type="button" disabled={del.pending} onClick={async () => {
              if (await confirm({ title: `Apagar a coleção “${saved.title}”?`, message: 'Os produtos NÃO são apagados, só saem desta coleção. As subcoleções sobem um nível.', confirmLabel: 'Apagar coleção', danger: true }))
                del.run(() => deleteCollectionAction(saved.id!), { onSuccess: () => router.push('/admin/colecoes/') });
            }} className="flex h-11 w-full items-center justify-center gap-2 rounded-xl text-sm font-medium text-red-600 transition hover:bg-red-50 disabled:opacity-50">
              <Trash2 className="h-4 w-4" /> Apagar coleção
            </button>
          )}
        </div>
      </div>

      <SaveBar show={dirty || isNew} saving={pending} onSave={save} onDiscard={discard}
        message={isNew ? 'Coleção nova, ainda não salva' : 'Você mudou coisas e ainda não salvou'} saveLabel="Salvar" discardLabel={isNew ? 'Cancelar' : 'Desfazer'} />

      <PreviewDock open={preview} onClose={() => setPreview(false)} url={liveShown ? liveUrl : null} reloadKey={reloadKey}
        unavailable={isNew ? 'Salve a coleção para ver como ela fica na loja.' : !saved.isVisible ? 'A coleção está escondida. Ligue “Aparece na loja?” e salve para ver a prévia.' : 'A coleção de cima está escondida, por isso esta não aparece na loja.'}
        note={dirty ? <span className="font-medium text-amber-700">Clique em Salvar para ver suas mudanças aqui.</span> : 'É exatamente assim que a cliente vê. Atualiza sozinha quando você salva.'} />
    </div>
  );
}

function isDescendant(tree: CollectionRow[], id: number, ancestor: number | undefined) {
  if (!ancestor) return false;
  const byId = new Map(tree.map(t => [t.id, t]));
  for (let p = byId.get(id)?.parentId ?? null, n = 0; p != null && n < 10; n++) { if (p === ancestor) return true; p = byId.get(p)?.parentId ?? null; }
  return false;
}

/* ---------------- "Produtos" card ---------------- */

function ProductsCard({ c, set, products, choices, hasChildren }: {
  c: CollectionState; set: (p: Partial<CollectionState>) => void; products: CatalogProduct[]; choices: CollectionChoice[]; hasChildren: boolean;
}) {
  const toast = useToast();
  const [picker, setPicker] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const [sel, setSel] = useState<number[]>([]);
  const byId = useMemo(() => new Map(products.map(p => [p.id, p])), [products]);
  const inCol = c.productIds.map(id => byId.get(id)).filter((p): p is CatalogProduct => !!p);
  const manual = c.sort === 'user';
  const sorted = manual ? inCol : sortForStore(inCol, c.sort);
  const sortable = useSortable(inCol.map(p => String(p.id)), keys => set({ productIds: keys.map(Number) }), { disabled: !manual });
  const ordered = manual ? sortable.order.map(k => byId.get(Number(k))).filter((p): p is CatalogProduct => !!p) : sorted;
  const validSel = sel.filter(id => c.productIds.includes(id));

  const changeSort = (s: CollectionSort) => {
    // switching to manual keeps the order the store shows right now
    if (s === 'user' && !manual) set({ sort: s, productIds: sorted.map(p => p.id) });
    else set({ sort: s });
  };
  const remove = (ids: number[]) => { set({ productIds: c.productIds.filter(id => !ids.includes(id)) }); setSel(s => s.filter(id => !ids.includes(id))); };
  const moveTo = (ids: number[], where: 'top' | 'bottom') => {
    const picked = (manual ? ordered.map(p => p.id) : sorted.map(p => p.id)).filter(id => ids.includes(id));
    const rest = (manual ? ordered.map(p => p.id) : sorted.map(p => p.id)).filter(id => !ids.includes(id));
    set({ productIds: where === 'top' ? [...picked, ...rest] : [...rest, ...picked], sort: 'user' });
    setSel([]);
  };
  const openPicker = (q = '') => { setPicker(q); setTyped(''); };

  return (
    <Section title="Produtos" padded={false} help={inCol.length ? `${inCol.length} produto${inCol.length === 1 ? '' : 's'} nesta coleção` : 'Escolha os produtos que aparecem nesta coleção.'}>
      {/* search + browse + sort (like Shopify) */}
      <div className="flex flex-col gap-2 px-4 sm:flex-row sm:px-5">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input value={typed} onChange={e => { const v = e.target.value; setTyped(v); if (v.trim()) openPicker(v); }}
            placeholder="Pesquisar produtos para adicionar" aria-label="Pesquisar produtos para adicionar" className={inputCls + ' !h-11 pl-9'} />
        </div>
        <div className="flex gap-2">
          <Button className="!h-11 flex-1 sm:flex-none" onClick={() => openPicker('')}><PackagePlus className="h-4 w-4" /> Procurar</Button>
          <Select<CollectionSort> className="flex-1 sm:w-52 [&>button]:!h-11" value={c.sort} onChange={changeSort} label="Ordem dos produtos na loja" align="right"
            icon={<ArrowUpDown className="h-4 w-4 shrink-0 text-gray-400" />}
            options={COLLECTION_SORTS.map(s => ({ value: s.value, label: `Ordenar: ${s.label}`, description: s.description }))} width="w-72" />
        </div>
      </div>

      <AnimatePresence initial={false}>
        {!manual && inCol.length > 1 && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="mx-4 mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-sky-50 px-3.5 py-3 text-[13px] text-sky-900 ring-1 ring-sky-100 sm:mx-5">
              <span className="flex-1">A loja mostra estes produtos por <b>{COLLECTION_SORTS.find(s => s.value === c.sort)?.label}</b>. Quer escolher a ordem você mesma?</span>
              <button type="button" onClick={() => changeSort('user')} className="h-9 rounded-lg bg-white px-3 font-medium text-sky-800 shadow-sm ring-1 ring-sky-200 hover:bg-sky-100">Arrastar na mão</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence initial={false}>
        {validSel.length > 0 && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="mt-3 flex flex-wrap items-center gap-2 border-y border-[#dcaeb5]/50 bg-[#fbf3f4] px-4 py-2 sm:px-5">
              <span className="mr-auto text-sm font-medium text-[#5a1f2d]">{validSel.length} marcado{validSel.length > 1 ? 's' : ''}</span>
              <Button size="sm" onClick={() => moveTo(validSel, 'top')}><ArrowUpToLine className="h-3.5 w-3.5" /> Pôr no começo</Button>
              <Button size="sm" onClick={() => moveTo(validSel, 'bottom')}><ArrowDownToLine className="h-3.5 w-3.5" /> Pôr no fim</Button>
              <Button size="sm" className="text-red-600 hover:bg-red-50" onClick={() => remove(validSel)}><X className="h-3.5 w-3.5" /> Tirar da coleção</Button>
              <button type="button" onClick={() => setSel([])} className="grid h-8 w-8 place-items-center rounded-lg text-gray-500 hover:bg-white" aria-label="Desmarcar"><X className="h-4 w-4" /></button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="pb-2 pt-3">
        {inCol.length === 0 ? (
          <div className="mx-4 mb-3 flex flex-col items-center rounded-2xl border-2 border-dashed border-gray-200 px-6 py-10 text-center sm:mx-5">
            <div className="relative mb-4 h-20 w-32" aria-hidden>
              <span className="absolute left-3 top-3 h-16 w-12 -rotate-6 rounded-lg bg-[#dcaeb5]/40" />
              <span className="absolute right-3 top-3 h-16 w-12 rotate-6 rounded-lg bg-[#f29fce]/30" />
              <span className="absolute left-1/2 top-0 grid h-20 w-14 -translate-x-1/2 place-items-center rounded-lg bg-white shadow-md ring-1 ring-gray-200"><PackagePlus className="h-6 w-6 text-[#7a2e3f]" /></span>
            </div>
            <p className="text-base font-semibold text-gray-900">Nenhum produto ainda</p>
            <p className="mt-1 max-w-xs text-sm text-gray-500">Clique no botão abaixo e marque os produtos que devem aparecer aqui.</p>
            <Button variant="primary" className="mt-5 !h-11 !px-5" onClick={() => openPicker('')}><PackagePlus className="h-4 w-4" /> Escolher produtos</Button>
          </div>
        ) : (
          <>
            {manual && inCol.length > 1 && (
              <p className="flex items-center gap-1.5 px-4 pb-2 text-[13px] text-gray-500 sm:px-5"><GripVertical className="h-4 w-4 text-gray-400" /> Segure e arraste para mudar a ordem. A loja mostra nesta mesma ordem{inCol.some(isSoldOut) ? ' (os esgotados ficam no fim)' : ''}.</p>
            )}
            <ul ref={sortable.containerRef} className="relative border-t border-gray-100">
              <AnimatePresence initial={false}>
                {ordered.map((p, i) => {
                  const k = String(p.id);
                  const active = sortable.activeKey === k;
                  const b = sortable.bind(k);
                  const inactive = p.status !== 'active';
                  const on = sel.includes(p.id);
                  return (
                    <motion.li key={k} ref={b.ref} onPointerDown={b.onPointerDown}
                      layout={!active} initial={{ opacity: 0 }} animate={{ opacity: 1, scale: active ? 1.015 : 1 }} exit={{ opacity: 0, transition: { duration: 0.15 } }}
                      transition={{ type: 'spring', stiffness: 520, damping: 42 }}
                      style={active ? { x: sortable.x, y: sortable.y, zIndex: 20 } : undefined}
                      className={cx('group relative select-none border-b border-gray-100 bg-white last:border-0', manual && 'sm:cursor-grab', active && 'cursor-grabbing rounded-xl border-transparent shadow-2xl ring-1 ring-[#7a2e3f]/40', on && 'bg-[#dcaeb5]/10')}>
                      <div className="flex items-center gap-2 px-2 py-2.5 sm:gap-3 sm:px-4">
                        {manual ? (
                          <button type="button" data-drag-handle onKeyDown={sortable.onHandleKey(k)} aria-label={`Arrastar ${p.title} (ou use as setas)`} title="Arraste para mudar a ordem"
                            className="grid h-10 w-7 shrink-0 touch-none place-items-center rounded-md text-gray-300 transition hover:bg-gray-100 hover:text-gray-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7a2e3f]/40">
                            <GripVertical className="h-5 w-5" />
                          </button>
                        ) : <span className="w-1" />}
                        <span className="w-6 shrink-0 text-right text-[13px] tabular-nums text-gray-400">{i + 1}.</span>
                        <span data-no-drag className="hidden sm:inline-flex"><Checkbox checked={on} onChange={() => setSel(s => (on ? s.filter(x => x !== p.id) : [...s, p.id]))} label={`Marcar ${p.title}`} /></span>
                        <Thumb src={p.image} className={cx('h-14 w-11', inactive && 'opacity-60')} sizes="44px" />
                        <span className="min-w-0 flex-1">
                          <span className="line-clamp-1 text-[15px] font-medium text-gray-900">{p.title}</span>
                          <span className="mt-1 flex flex-wrap items-center gap-1.5">
                            <span className="text-[13px] tabular-nums text-gray-600">{p.price != null ? brl(p.price) : 'Sem preço'}</span>
                            <StockBadge stock={p.stock} untracked={p.untracked} compact />
                          </span>
                        </span>
                        <span className="hidden sm:block">{inactive ? <StatusPill status={p.status} /> : <Pill tone="green" dot>À venda</Pill>}</span>
                        <button type="button" onClick={() => remove([p.id])} aria-label={`Tirar ${p.title} desta coleção`} title="Tirar desta coleção"
                          className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-gray-400 transition hover:bg-red-50 hover:text-red-600">
                          <X className="h-5 w-5" />
                        </button>
                      </div>
                    </motion.li>
                  );
                })}
              </AnimatePresence>
            </ul>
            {hasChildren && <p className="px-4 pt-2 text-[13px] text-gray-500 sm:px-5">Na loja, esta coleção também mostra os produtos das subcoleções dela (depois destes).</p>}
          </>
        )}
      </div>

      <ProductPicker open={picker !== null} initialQuery={picker ?? ''} onClose={() => setPicker(null)} products={products} collections={choices} already={c.productIds}
        onAdd={ids => { set({ productIds: [...c.productIds, ...ids.filter(id => !c.productIds.includes(id))] }); toast.info(`${ids.length} produto${ids.length > 1 ? 's' : ''} na lista. Clique em Salvar lá em cima para valer na loja.`); }} />
    </Section>
  );
}
