'use client';
// Options (Tamanho, Cor…) typed as chips, and the variants table with price/stock per combination.
import { useState } from 'react';
import Image from 'next/image';
import { AnimatePresence, motion } from 'motion/react';
import { ImageOff, Plus, Trash2, X } from 'lucide-react';
import type { ProductInput } from '@/lib/admin/actions/products';
import { discountPercent } from '@/lib/money';
import { cx, inputCls } from '../ui/basic';
import { Button, Checkbox } from '../ui/controls';
import { ChipsInput, MoneyInput } from '../ui/editors';
import type { MediaImage } from './product-media';
import { Stepper } from './products-list';
import { Pill, Popover } from './ui';

export type Variant = ProductInput['variants'][number];
export type Option = { key: string; name: string; values: string[] };

export const vkey = (vals: string[]) => vals.join('\u0001');
export function cartesian(options: Option[]): string[][] {
  const opts = options.filter(o => o.name.trim() && o.values.length);
  return opts.reduce<string[][]>((acc, o) => acc.flatMap(a => o.values.map(v => [...a, v])), [[]]);
}

const SUGGEST: Record<string, string[][]> = {
  tamanho: [['PP', 'P', 'M', 'G', 'GG'], ['34', '36', '38', '40', '42', '44'], ['Único']],
  cor: [['Preto', 'Branco', 'Off white', 'Bege', 'Marrom', 'Rosa', 'Vermelho', 'Azul', 'Verde', 'Amarelo']],
};
const suggestFor = (name: string) => (/^tam/i.test(name) ? SUGGEST.tamanho : /^cor/i.test(name) ? SUGGEST.cor : null);

export function OptionsEditor({ options, onChange }: { options: Option[]; onChange: (o: Option[]) => void }) {
  const upd = (i: number, patch: Partial<Option>) => onChange(options.map((o, j) => (j === i ? { ...o, ...patch } : o)));
  const add = (name: string) => onChange([...options, { key: Math.random().toString(36).slice(2), name, values: [] }]);
  const has = (re: RegExp) => options.some(o => re.test(o.name));
  return (
    <div className="space-y-3">
      <AnimatePresence initial={false}>
        {options.map((o, i) => {
          const sug = suggestFor(o.name);
          return (
            <motion.div key={o.key} layout initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
              <div className="rounded-xl border border-gray-200 bg-gray-50/60 p-3 sm:p-4">
                <div className="flex items-center gap-2">
                  <input value={o.name} onChange={e => upd(i, { name: e.target.value })} placeholder="Nome (ex.: Tamanho)" aria-label="Nome da variação"
                    className={inputCls + ' !w-44 font-medium'} />
                  <span className="flex-1" />
                  <button type="button" onClick={() => onChange(options.filter((_, j) => j !== i))} className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm text-gray-500 hover:bg-red-50 hover:text-red-600" aria-label={`Remover ${o.name || 'variação'}`}>
                    <Trash2 className="h-4 w-4" /> <span className="hidden sm:inline">Remover</span>
                  </button>
                </div>
                <div className="mt-2.5">
                  <ChipsInput value={o.values} onChange={v => upd(i, { values: v })} placeholder="Digite um valor (ex.: P) e aperte Enter" />
                  <p className="mt-1.5 text-[13px] text-gray-500">Digite cada opção e aperte <kbd className="rounded border border-gray-300 bg-white px-1 text-[11px]">Enter</kbd>.</p>
                </div>
                {sug && (
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    <span className="text-xs text-gray-500">Toque para adicionar:</span>
                    {sug.flat().filter(v => !o.values.some(x => x.toLowerCase() === v.toLowerCase())).map(v => (
                      <button key={v} type="button" onClick={() => upd(i, { values: [...o.values, v] })}
                        className="inline-flex h-7 items-center gap-1 rounded-full border border-dashed border-gray-300 bg-white px-2.5 text-xs text-gray-700 transition hover:border-[#7a2e3f] hover:text-[#5a1f2d]">
                        <Plus className="h-3 w-3" />{v}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          );
        })}
      </AnimatePresence>
      {options.length < 3 && (
        <div className="flex flex-wrap gap-2">
          {!has(/^tam/i) && <Button onClick={() => add('Tamanho')}><Plus className="h-4 w-4" /> Tamanho</Button>}
          {!has(/^cor/i) && <Button onClick={() => add('Cor')}><Plus className="h-4 w-4" /> Cor</Button>}
          <Button variant="ghost" onClick={() => add('')}><Plus className="h-4 w-4" /> Outra variação</Button>
        </div>
      )}
    </div>
  );
}

export function VariantsTable({ variants, images, onChange, onBulk }: {
  variants: Variant[]; images: MediaImage[]; onChange: (i: number, p: Partial<Variant>) => void; onBulk: (p: Partial<Variant>) => void;
}) {
  const [bulkPrice, setBulkPrice] = useState<number | null>(null);
  const [bulkCompare, setBulkCompare] = useState<number | null>(null);
  const [bulkStock, setBulkStock] = useState('');
  const [showSku, setShowSku] = useState(variants.some(v => v.sku));
  const canApply = bulkPrice != null || bulkCompare != null || bulkStock !== '';
  const apply = () => {
    const patch: Partial<Variant> = {};
    if (bulkPrice != null) patch.priceCents = bulkPrice;
    if (bulkCompare != null) patch.compareAtCents = bulkCompare || null;
    if (bulkStock !== '') patch.stock = Number(bulkStock);
    onBulk(patch);
    setBulkPrice(null); setBulkCompare(null); setBulkStock('');
  };
  return (
    <div>
      <div className="mb-3 rounded-xl bg-[#fbf3f4] p-3 ring-1 ring-[#dcaeb5]/40">
        <p className="mb-2 text-sm font-medium text-[#5a1f2d]">Mudar todas de uma vez</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_1fr_110px_auto]">
          <MoneyInput cents={bulkPrice} onChange={setBulkPrice} placeholder="Preço" />
          <MoneyInput cents={bulkCompare} onChange={setBulkCompare} placeholder="Preço antes" />
          <input value={bulkStock} onChange={e => setBulkStock(e.target.value.replace(/\D/g, ''))} placeholder="Estoque" inputMode="numeric" aria-label="Estoque para todas" className={inputCls} />
          <Button variant="primary" disabled={!canApply} onClick={apply}>Aplicar a todas</Button>
        </div>
      </div>

      {/* desktop table */}
      <div className="hidden overflow-x-auto rounded-xl border border-gray-200 md:block">
        <div className={showSku ? 'min-w-[680px]' : 'min-w-[568px]'}>
        <div className={cx('grid items-center gap-2 border-b border-gray-200 bg-gray-50 px-3 py-2 text-xs font-medium text-gray-500', showSku ? 'grid-cols-[44px_minmax(96px,1fr)_108px_108px_116px_110px_56px]' : 'grid-cols-[44px_minmax(96px,1fr)_108px_108px_116px_56px]')}>
          <span>Foto</span><span>Variação</span><span>Preço</span><span>Preço antes</span><span>Estoque</span>{showSku && <span>Código</span>}<span className="text-center leading-tight" title="Vender mesmo sem estoque (sob encomenda)">Sem limite</span>
        </div>
        {variants.map((v, i) => (
          <div key={vkey(v.optionValues) || 'default'} className={cx('grid items-center gap-2 border-b border-gray-100 px-3 py-2 last:border-0', showSku ? 'grid-cols-[44px_minmax(96px,1fr)_108px_108px_116px_110px_56px]' : 'grid-cols-[44px_minmax(96px,1fr)_108px_108px_116px_56px]')}>
            <VariantImage v={v} images={images} onPick={url => onChange(i, { imageUrl: url })} />
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium text-gray-900">{v.optionValues.join(' / ')}</span>
              {v.compareAtCents != null && v.compareAtCents > v.priceCents && <Pill tone="teal">-{discountPercent(v.priceCents, v.compareAtCents)}%</Pill>}
            </span>
            <MoneyInput cents={v.priceCents} onChange={c => onChange(i, { priceCents: c ?? 0 })} />
            <MoneyInput cents={v.compareAtCents} onChange={c => onChange(i, { compareAtCents: c })} placeholder="—" />
            {v.trackStock ? <Stepper value={Math.max(0, v.stock)} onChange={n => onChange(i, { stock: n })} label={`Estoque de ${v.optionValues.join(' / ')}`} /> : <span className="text-xs text-sky-700">Sem limite</span>}
            {showSku && <input value={v.sku ?? ''} onChange={e => onChange(i, { sku: e.target.value || null })} className={inputCls + ' font-mono text-xs'} aria-label="Código (SKU)" />}
            <span className="flex justify-center"><Checkbox checked={!v.trackStock} onChange={c => onChange(i, { trackStock: !c })} label="Vender mesmo sem estoque" /></span>
          </div>
        ))}
        </div>
      </div>

      {/* phone cards */}
      <ul className="space-y-2 md:hidden">
        {variants.map((v, i) => (
          <li key={vkey(v.optionValues) || 'default'} className="rounded-xl border border-gray-200 p-3">
            <div className="mb-2.5 flex items-center gap-2.5">
              <VariantImage v={v} images={images} onPick={url => onChange(i, { imageUrl: url })} />
              <span className="flex-1 text-[15px] font-semibold text-gray-900">{v.optionValues.join(' / ')}</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs font-medium text-gray-600">Preço<MoneyInput cents={v.priceCents} onChange={c => onChange(i, { priceCents: c ?? 0 })} className="mt-1" /></label>
              <label className="text-xs font-medium text-gray-600">Preço antes<MoneyInput cents={v.compareAtCents} onChange={c => onChange(i, { compareAtCents: c })} className="mt-1" placeholder="—" /></label>
            </div>
            <div className="mt-2 flex items-center justify-between gap-2">
              {v.trackStock ? <Stepper value={Math.max(0, v.stock)} onChange={n => onChange(i, { stock: n })} label={`Estoque de ${v.optionValues.join(' / ')}`} /> : <span className="text-sm text-sky-700">Vende sem limite</span>}
              <label className="flex items-center gap-2 text-xs text-gray-600"><Checkbox checked={!v.trackStock} onChange={c => onChange(i, { trackStock: !c })} /> Sem limite</label>
            </div>
          </li>
        ))}
      </ul>

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] text-gray-500">“Sem limite” = vende mesmo com estoque zerado (sob encomenda).</p>
        {!showSku && <button type="button" onClick={() => setShowSku(true)} className="text-[13px] font-medium text-[#66253a] hover:underline">Mostrar códigos (SKU)</button>}
      </div>
      {variants.some(v => v.compareAtCents && v.compareAtCents <= v.priceCents) && (
        <p className="mt-1 text-[13px] font-medium text-orange-600">O “preço antes” precisa ser maior que o preço, senão ele não aparece riscado.</p>
      )}
    </div>
  );
}

function VariantImage({ v, images, onPick }: { v: Variant; images: MediaImage[]; onPick: (url: string | null) => void }) {
  const [open, setOpen] = useState(false);
  const img = v.imageUrl ? images.find(im => im.url === v.imageUrl) : null;
  return (
    <div className="relative">
      <button type="button" onClick={() => setOpen(o => !o)} title="Escolher a foto desta variação" aria-label="Escolher a foto desta variação"
        className="relative grid h-14 w-11 place-items-center overflow-hidden rounded-lg bg-gray-100 ring-1 ring-gray-200 transition hover:ring-2 hover:ring-[#7a2e3f]">
        {img ? <Image src={img.url} alt="" fill sizes="44px" className="object-cover" /> : <ImageOff className="h-4 w-4 text-gray-300" />}
      </button>
      <Popover open={open} onClose={() => setOpen(false)} width="w-72" className="p-2.5">
        <p className="mb-2 text-xs font-medium text-gray-600">Foto desta variação</p>
        {images.length === 0 ? <p className="text-sm text-gray-500">Adicione fotos ao produto primeiro.</p> : (
          <div className="grid grid-cols-5 gap-1.5">
            <button type="button" onClick={() => { onPick(null); setOpen(false); }} className={cx('grid aspect-[3/4] place-items-center rounded-md bg-gray-100 ring-1', !v.imageUrl ? 'ring-2 ring-[#7a2e3f]' : 'ring-gray-200')} aria-label="Sem foto"><X className="h-3.5 w-3.5 text-gray-400" /></button>
            {images.map((im, n) => (
              <button key={im.key} type="button" aria-label={`Usar a foto ${n + 1}`} onClick={() => { onPick(im.url); setOpen(false); }} className={cx('relative aspect-[3/4] overflow-hidden rounded-md ring-1', v.imageUrl === im.url ? 'ring-2 ring-[#7a2e3f]' : 'ring-gray-200')}>
                <Image src={im.url} alt="" fill sizes="50px" className="object-cover" />
              </button>
            ))}
          </div>
        )}
      </Popover>
    </div>
  );
}
