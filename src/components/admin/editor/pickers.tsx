'use client';
// Image, link, collection and product pickers for the theme editor.
import { shrinkImage } from '@/lib/shrink-image';
import { useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import { AnimatePresence, Reorder, motion } from 'motion/react';
import {
  AlertTriangle, Check, ChevronDown, FileText, FolderTree, Globe, GripVertical, Home, ImageOff, ImagePlus, Link2, Package, Plus, Search, Trash2, X,
} from 'lucide-react';
import { brl } from '@/lib/money';
import type { Focal, ImageRef } from '@/lib/theme/schema';
import { uploadThemeImageAction } from '@/lib/theme/actions';
import { useToast } from '@/components/admin/ui/feedback';
import { useEditorData } from './context';
import { Btn, Modal, Popover, cx, inputCls } from './ui';

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const ACCEPT = 'image/jpeg,image/png,image/webp';

function Thumb({ src, className = 'h-12 w-10' }: { src: string | null; className?: string }) {
  return (
    <span className={cx('relative grid shrink-0 place-items-center overflow-hidden rounded-lg bg-gray-100 ring-1 ring-black/5', className)}>
      {src ? <Image src={src} alt="" fill sizes="60px" className="object-cover" /> : <ImageOff className="h-4 w-4 text-gray-300" />}
    </span>
  );
}

function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
      <input autoFocus value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} className={inputCls + ' h-11 pl-10'} />
    </div>
  );
}

/* ---------------- image ---------------- */

const FOCALS: { v: Focal; label: string }[] = [{ v: 'top', label: 'Em cima' }, { v: 'left', label: 'Esquerda' }, { v: 'center', label: 'Meio' }, { v: 'right', label: 'Direita' }, { v: 'bottom', label: 'Embaixo' }];

export function ImagePicker({ value, onChange, ideal, focal, folder = 'banners', removable = true, logo = false }: {
  value: ImageRef | null; onChange: (v: ImageRef | null) => void; ideal?: { w: number; h: number }; focal?: boolean; folder?: 'banners' | 'brand';
  /** false for images that can only be replaced (the logo) */
  removable?: boolean;
  /** logo shown whole (not cropped) over the store color that wraps the picker */
  logo?: boolean;
}) {
  const toast = useToast();
  const { library } = useEditorData();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [lib, setLib] = useState(false);
  const upload = async (files: FileList | null) => {
    const f = files?.[0];
    if (!f) return;
    if (!ACCEPT.split(',').includes(f.type)) { toast.error('Envie uma foto JPG, PNG ou WEBP.'); return; }
    if (f.size > 30 * 1024 * 1024) { toast.error('A foto é maior que 30 MB. Escolha uma menor.'); return; }
    setBusy(true);
    try {
      const fd = new FormData(); fd.set('file', await shrinkImage(f)); fd.set('folder', folder);
      const r = await uploadThemeImageAction(fd);
      if (r.ok && r.data) onChange({ url: r.data.url, width: r.data.width, height: r.data.height });
      else if (!r.ok) toast.error(r.error);
    } catch { toast.error('Não foi possível enviar a foto.'); } finally { setBusy(false); }
  };
  // cropping hint: compare the image shape with the ideal shape
  const warn = value?.width && value?.height && ideal ? (() => {
    const r = value.width / value.height, i = ideal.w / ideal.h;
    if (r > i * 1.25) return 'Esta foto é mais larga que o ideal: as laterais podem ser cortadas.';
    if (r < i / 1.25) return 'Esta foto é mais alta que o ideal: o topo e o pé podem ser cortados.';
    return null;
  })() : null;
  const aspect = ideal ? `${ideal.w} / ${ideal.h}` : '16 / 9';
  return (
    <div className="space-y-2">
      <div onDragOver={e => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={e => { e.preventDefault(); setOver(false); upload(e.dataTransfer.files); }}
        className={cx('group relative w-full overflow-hidden rounded-2xl border-2 border-dashed transition', over ? 'border-[#7a2e3f] bg-[#dcaeb5]/15' : value ? (logo ? 'border-white/40' : 'border-transparent bg-gray-100') : 'border-gray-300 bg-gray-50')}
        style={{ aspectRatio: aspect, maxHeight: 260 }}>
        {value ? (
          <>
            <Image src={value.url} alt="" fill sizes="320px" className={logo ? 'object-contain p-3' : 'object-cover'} style={{ objectPosition: value.focal ? { top: 'center top', bottom: 'center bottom', left: 'left center', right: 'right center', center: 'center' }[value.focal] : undefined }} />
            <div className="absolute inset-x-2 bottom-2 flex gap-2 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100">
              <button type="button" onClick={() => input.current?.click()} className="flex-1 rounded-xl bg-white/95 py-2 text-[13px] font-semibold text-gray-900 shadow">Trocar foto</button>
              {removable && <button type="button" onClick={() => onChange(null)} className="grid w-10 place-items-center rounded-xl bg-white/95 text-red-600 shadow" aria-label="Tirar foto"><Trash2 className="h-4 w-4" /></button>}
            </div>
          </>
        ) : (
          <button type="button" onClick={() => input.current?.click()} className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 text-gray-500 hover:text-gray-800">
            <span className="grid h-11 w-11 place-items-center rounded-full bg-white shadow-sm"><ImagePlus className="h-5 w-5" /></span>
            <span className="text-[14px] font-semibold">Enviar foto</span>
            <span className="text-[12px]">ou arraste a foto para cá</span>
          </button>
        )}
        {busy && <div className="absolute inset-0 grid place-items-center bg-white/80"><span className="h-8 w-8 animate-spin rounded-full border-[3px] border-[#7a2e3f]/25 border-t-[#7a2e3f]" /></div>}
      </div>
      <div className={cx('flex items-center justify-between gap-2', logo && 'rounded-lg bg-white/90 px-2 py-1')}>
        {ideal && <p className="text-[12px] text-gray-500">Ideal: {ideal.w} × {ideal.h} px</p>}
        {library.length > 0 && <button type="button" onClick={() => setLib(true)} className="ml-auto text-[13px] font-semibold text-[#66253a] hover:underline">Usar foto da loja</button>}
      </div>
      {warn && <p className="flex items-start gap-1.5 rounded-lg bg-amber-50 px-2.5 py-2 text-[12px] text-amber-800"><AlertTriangle className="mt-px h-3.5 w-3.5 shrink-0" />{warn}</p>}
      {focal && value && (
        <div>
          <p className="mb-1.5 text-[13px] font-semibold text-gray-700">Qual parte da foto deve aparecer?</p>
          <div className="grid grid-cols-5 gap-1 rounded-xl bg-gray-100 p-1">
            {FOCALS.map(f => {
              const on = (value.focal ?? 'center') === f.v;
              return <button key={f.v} type="button" onClick={() => onChange({ ...value, focal: f.v })} className={cx('h-9 rounded-lg text-[12px] font-semibold', on ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-800')}>{f.label}</button>;
            })}
          </div>
        </div>
      )}
      <input ref={input} type="file" accept={ACCEPT} className="hidden" onChange={e => { upload(e.target.files); e.target.value = ''; }} />
      <Modal open={lib} onClose={() => setLib(false)} title="Fotos da loja" wide>
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
          {library.map(u => (
            <button key={u} type="button" onClick={() => { onChange({ url: u, width: null, height: null }); setLib(false); }}
              className="relative aspect-square overflow-hidden rounded-xl bg-gray-100 ring-1 ring-black/5 transition hover:ring-2 hover:ring-[#7a2e3f]">
              <Image src={u} alt="" fill sizes="160px" className="object-cover" />
            </button>
          ))}
        </div>
      </Modal>
    </div>
  );
}

/* ---------------- link ---------------- */

type Target = { kind: 'fixed' | 'collection' | 'product' | 'page'; title: string; url: string; image?: string | null; depth?: number };
const KIND_ICON = { fixed: Home, collection: FolderTree, product: Package, page: FileText };
const KIND_NAME = { fixed: 'Página', collection: 'Categoria', product: 'Produto', page: 'Página' };

function useTargets(): Target[] {
  const { products, collections, pages } = useEditorData();
  return useMemo(() => [
    { kind: 'fixed', title: 'Página inicial', url: '/' },
    { kind: 'fixed', title: 'Todos os produtos', url: '/produtos/' },
    { kind: 'fixed', title: 'Contato', url: '/contato/' },
    { kind: 'fixed', title: 'Rastrear pedido', url: '/rastreio/' },
    ...collections.map(c => ({ kind: 'collection' as const, title: c.title, url: c.path, image: c.image, depth: c.depth })),
    ...pages.filter(p => p.visible).map(p => ({ kind: 'page' as const, title: p.title, url: `/${p.handle}/` })),
    ...products.filter(p => p.active).map(p => ({ kind: 'product' as const, title: p.title, url: `/produtos/${p.handle}/`, image: p.image })),
  ], [products, collections, pages]);
}

export function LinkPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const targets = useTargets();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'collection' | 'product' | 'page' | 'url'>('collection');
  const [q, setQ] = useState('');
  const [url, setUrl] = useState('');
  const ref = useRef<HTMLButtonElement>(null);
  const current = targets.find(t => t.url === value);
  const list = targets.filter(t => (tab === 'page' ? t.kind === 'page' || t.kind === 'fixed' : t.kind === tab) && (!q || norm(t.title).includes(norm(q)))).slice(0, 80);
  const Icon = current ? KIND_ICON[current.kind] : value ? Globe : Link2;
  const pick = (u: string) => { onChange(u); setOpen(false); setQ(''); };
  return (
    <>
      <div className="flex gap-2">
        <button ref={ref} type="button" onClick={() => { setOpen(o => !o); setUrl(current ? '' : value); }}
          className="flex h-12 min-w-0 flex-1 items-center gap-3 rounded-xl border border-gray-200 bg-white px-3 text-left shadow-sm transition hover:border-gray-300">
          {current?.image ? <Thumb src={current.image} className="h-8 w-8" /> : <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-gray-100 text-gray-500"><Icon className="h-4 w-4" /></span>}
          <span className="min-w-0 flex-1">
            {value ? (
              <>
                <span className="block truncate text-[14px] font-semibold text-gray-900">{current ? current.title : value}</span>
                <span className="block text-[12px] text-gray-500">{current ? KIND_NAME[current.kind] : 'Endereço'}</span>
              </>
            ) : <span className="text-[14px] text-gray-500">Nenhum link — escolher</span>}
          </span>
          <ChevronDown className="h-4 w-4 shrink-0 text-gray-400" />
        </button>
        {value && <button type="button" onClick={() => onChange('')} className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-gray-200 bg-white text-gray-500 shadow-sm hover:text-red-600" aria-label="Tirar link"><X className="h-4 w-4" /></button>}
      </div>
      <Popover anchor={ref} open={open} onClose={() => setOpen(false)} width={340}>
        <div className="grid grid-cols-4 gap-1 border-b border-gray-100 bg-gray-50 p-1.5">
          {([['collection', 'Categoria'], ['product', 'Produto'], ['page', 'Página'], ['url', 'Endereço']] as const).map(([k, l]) => (
            <button key={k} type="button" onClick={() => { setTab(k); setQ(''); }} className={cx('h-9 rounded-lg text-[12px] font-semibold', tab === k ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-800')}>{l}</button>
          ))}
        </div>
        {tab === 'url' ? (
          <div className="space-y-2 p-3">
            <p className="text-[13px] text-gray-600">Cole o endereço completo (ex.: https://wa.me/55…) ou um caminho da loja (ex.: /produtos/).</p>
            <input autoFocus value={url} onChange={e => setUrl(e.target.value)} placeholder="https://…" className={inputCls}
              onKeyDown={e => { if (e.key === 'Enter') pick(url.trim()); }} />
            <Btn variant="primary" className="w-full" onClick={() => pick(url.trim())} disabled={!/^(\/(?!\/)|https?:\/\/|mailto:|tel:)/i.test(url.trim())}>Usar este endereço</Btn>
          </div>
        ) : (
          <div className="p-2">
            <div className="p-1"><SearchBox value={q} onChange={setQ} placeholder={tab === 'product' ? 'Buscar produto' : tab === 'page' ? 'Buscar página' : 'Buscar categoria'} /></div>
            <div className="mt-1 max-h-72 overflow-y-auto">
              {list.length === 0 && <p className="py-8 text-center text-[13px] text-gray-500">Nada encontrado.</p>}
              {list.map(t => {
                const I = KIND_ICON[t.kind];
                return (
                  <button key={t.kind + t.url} type="button" onClick={() => pick(t.url)} style={{ paddingLeft: 8 + (t.depth ?? 0) * 14 }}
                    className={cx('flex w-full items-center gap-3 rounded-xl py-2 pr-2 text-left hover:bg-gray-50', value === t.url && 'bg-[#dcaeb5]/20')}>
                    {t.kind === 'product' || t.kind === 'collection' ? <Thumb src={t.image ?? null} className="h-10 w-9" /> : <span className="grid h-10 w-9 place-items-center rounded-lg bg-gray-100 text-gray-500"><I className="h-4 w-4" /></span>}
                    <span className="min-w-0 flex-1 truncate text-[14px] text-gray-800">{t.title}</span>
                    {value === t.url && <Check className="h-4 w-4 text-[#66253a]" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </Popover>
    </>
  );
}

/* ---------------- collection ---------------- */

export function CollectionPicker({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  const { collections } = useEditorData();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const ref = useRef<HTMLButtonElement>(null);
  const cur = collections.find(c => c.id === value);
  const list = collections.filter(c => !q || norm(c.title).includes(norm(q)));
  return (
    <>
      <button ref={ref} type="button" onClick={() => setOpen(o => !o)} className="flex min-h-14 w-full items-center gap-3 rounded-xl border border-gray-200 bg-white p-2 text-left shadow-sm transition hover:border-gray-300">
        <Thumb src={cur?.image ?? null} className="h-11 w-10" />
        <span className="min-w-0 flex-1">
          {cur ? <><span className="block truncate text-[14px] font-semibold text-gray-900">{cur.title}</span><span className="text-[12px] text-gray-500">{cur.count} {cur.count === 1 ? 'produto' : 'produtos'}</span></>
            : <span className="text-[14px] text-gray-500">Escolher categoria</span>}
        </span>
        <ChevronDown className="mr-1 h-4 w-4 text-gray-400" />
      </button>
      <Popover anchor={ref} open={open} onClose={() => setOpen(false)} width={340}>
        <div className="p-2">
          <div className="p-1"><SearchBox value={q} onChange={setQ} placeholder="Buscar categoria" /></div>
          <div className="mt-1 max-h-80 overflow-y-auto">
            {list.map(c => (
              <button key={c.id} type="button" onClick={() => { onChange(c.id); setOpen(false); setQ(''); }} style={{ paddingLeft: 8 + c.depth * 16 }}
                className={cx('flex w-full items-center gap-3 rounded-xl py-2 pr-2 text-left hover:bg-gray-50', value === c.id && 'bg-[#dcaeb5]/20')}>
                <Thumb src={c.image} className="h-10 w-9" />
                <span className="min-w-0 flex-1"><span className="block truncate text-[14px] text-gray-800">{c.title}</span><span className={cx('text-[12px]', c.count ? 'text-gray-500' : 'text-amber-600')}>{c.count ? `${c.count} produtos` : 'Vazia (não aparece na loja)'}</span></span>
                {value === c.id && <Check className="h-4 w-4 text-[#66253a]" />}
              </button>
            ))}
          </div>
        </div>
      </Popover>
    </>
  );
}

/* ---------------- products ---------------- */

export function ProductsPicker({ value, onChange }: { value: number[]; onChange: (v: number[]) => void }) {
  const { products } = useEditorData();
  const byId = useMemo(() => new Map(products.map(p => [p.id, p])), [products]);
  const ids = value.filter(i => byId.has(i));
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<number[]>([]);
  const list = products.filter(p => !q || norm(p.title).includes(norm(q))).slice(0, 200);
  return (
    <div className="space-y-2">
      {ids.length === 0 ? (
        <div className="rounded-xl border-2 border-dashed border-gray-200 px-4 py-6 text-center">
          <Package className="mx-auto h-6 w-6 text-gray-300" />
          <p className="mt-1 text-[14px] text-gray-500">Nenhum produto escolhido ainda.</p>
        </div>
      ) : (
        <Reorder.Group axis="y" values={ids} onReorder={onChange} className="space-y-1.5">
          {ids.map(id => {
            const p = byId.get(id)!;
            return (
              <Reorder.Item key={id} value={id} whileDrag={{ scale: 1.03, boxShadow: '0 12px 30px rgba(0,0,0,.15)' }}
                className="flex cursor-grab items-center gap-2.5 rounded-xl border border-gray-200 bg-white p-2 shadow-sm active:cursor-grabbing">
                <GripVertical className="h-4 w-4 shrink-0 text-gray-300" />
                <Thumb src={p.image} className="h-11 w-9" />
                <span className="min-w-0 flex-1"><span className="line-clamp-1 text-[13px] font-semibold text-gray-800">{p.title}</span>
                  <span className="text-[12px] text-gray-500">{p.price != null ? brl(p.price) : ''}{!p.active && ' · não está à venda'}</span></span>
                <button type="button" onPointerDown={e => e.stopPropagation()} onClick={() => onChange(ids.filter(x => x !== id))} className="grid h-9 w-9 place-items-center rounded-lg text-gray-400 hover:bg-red-50 hover:text-red-600" aria-label={`Tirar ${p.title}`}><X className="h-4 w-4" /></button>
              </Reorder.Item>
            );
          })}
        </Reorder.Group>
      )}
      <Btn className="w-full" onClick={() => { setSel(ids); setQ(''); setOpen(true); }}><Plus className="h-4 w-4" /> Escolher produtos</Btn>
      <Modal open={open} onClose={() => setOpen(false)} title="Escolher produtos" wide
        footer={<><span className="mr-auto text-[13px] text-gray-500">{sel.length} escolhido(s)</span><Btn onClick={() => setOpen(false)}>Cancelar</Btn><Btn variant="primary" onClick={() => { onChange([...ids.filter(i => sel.includes(i)), ...sel.filter(i => !ids.includes(i))]); setOpen(false); }}>Pronto</Btn></>}>
        <SearchBox value={q} onChange={setQ} placeholder="Buscar produto pelo nome" />
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {list.map(p => {
            const on = sel.includes(p.id);
            return (
              <button key={p.id} type="button" onClick={() => setSel(s => (on ? s.filter(x => x !== p.id) : [...s, p.id]))}
                className={cx('group relative overflow-hidden rounded-2xl border-2 bg-white text-left transition', on ? 'border-[#7a2e3f] shadow-md' : 'border-transparent ring-1 ring-gray-200 hover:ring-gray-300')}>
                <span className="relative block aspect-[3/4] bg-gray-100">{p.image && <Image src={p.image} alt="" fill sizes="180px" className="object-cover" />}</span>
                <AnimatePresence>{on && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} className="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-[#66253a] text-white shadow"><Check className="h-4 w-4" /></motion.span>}</AnimatePresence>
                <span className="block p-2"><span className="line-clamp-2 text-[12px] font-semibold leading-tight text-gray-800">{p.title}</span><span className="text-[12px] text-gray-500">{p.price != null ? brl(p.price) : ''}</span></span>
              </button>
            );
          })}
        </div>
        {list.length === 0 && <p className="py-10 text-center text-[14px] text-gray-500">Nenhum produto encontrado.</p>}
      </Modal>
    </div>
  );
}

