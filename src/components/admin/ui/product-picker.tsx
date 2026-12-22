'use client';
import { useMemo, useState } from 'react';
import Image from 'next/image';
import { Reorder } from 'motion/react';
import { GripVertical, ImageOff, Plus, Search, X } from 'lucide-react';
import { brl } from '@/lib/money';
import { Badge, cx, inputCls } from './basic';
import { Button, Checkbox } from './controls';
import { Modal } from './feedback';

export type PickerProduct = { id: number; title: string; handle: string; status: string; image: string | null; price: number | null };

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Modal to choose products (multi or single). */
export function ProductPickerModal({ open, onClose, products, selected, onConfirm, single, title = 'Escolher produtos' }: {
  open: boolean; onClose: () => void; products: PickerProduct[]; selected: number[]; onConfirm: (ids: number[]) => void; single?: boolean; title?: string;
}) {
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<number[]>(selected);
  const [lastOpen, setLastOpen] = useState(open);
  if (open !== lastOpen) { setLastOpen(open); if (open) { setSel(selected); setQ(''); } }
  const list = useMemo(() => products.filter(p => !q || norm(p.title).includes(norm(q)) || p.handle.includes(norm(q))).slice(0, 200), [products, q]);
  return (
    <Modal open={open} onClose={onClose} title={title} size="lg"
      footer={!single && <><span className="mr-auto self-center text-xs text-gray-500">{sel.length} selecionado(s)</span><Button onClick={onClose}>Cancelar</Button><Button variant="primary" onClick={() => { onConfirm(sel); onClose(); }}>Confirmar</Button></>}>
      <div className="relative mb-3">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
        <input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar produto" className={inputCls + ' pl-9'} />
      </div>
      <ul className="-mx-2 max-h-[55dvh] divide-y divide-gray-50 overflow-y-auto">
        {list.map(p => {
          const on = sel.includes(p.id);
          return (
            <li key={p.id}>
              <button type="button" onClick={() => { if (single) { onConfirm([p.id]); onClose(); } else setSel(s => (on ? s.filter(x => x !== p.id) : [...s, p.id])); }}
                className={cx('flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-gray-50', on && 'bg-[#dcaeb5]/15')}>
                {!single && <Checkbox checked={on} onChange={() => {}} className="pointer-events-none" />}
                <Thumb src={p.image} />
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-1 text-sm font-medium text-gray-800">{p.title}</span>
                  <span className="text-xs text-gray-500">{p.price != null ? brl(p.price) : '—'}</span>
                </span>
                {p.status !== 'active' && <Badge tone="gray">{p.status === 'draft' ? 'Rascunho' : 'Arquivado'}</Badge>}
              </button>
            </li>
          );
        })}
        {list.length === 0 && <li className="py-10 text-center text-sm text-gray-500">Nenhum produto encontrado.</li>}
      </ul>
    </Modal>
  );
}

function Thumb({ src }: { src: string | null }) {
  return (
    <span className="relative grid h-12 w-10 shrink-0 place-items-center overflow-hidden rounded-md bg-gray-100 ring-1 ring-gray-200/70">
      {src ? <Image src={src} alt="" fill sizes="40px" className="object-cover" /> : <ImageOff className="h-3.5 w-3.5 text-gray-300" />}
    </span>
  );
}

/** Ordered product list with drag reorder, remove and "add" (opens the picker). */
export function OrderedProducts({ ids, onChange, products, emptyText = 'Nenhum produto escolhido.' }: { ids: number[]; onChange: (ids: number[]) => void; products: PickerProduct[]; emptyText?: string }) {
  const [open, setOpen] = useState(false);
  const byId = useMemo(() => new Map(products.map(p => [p.id, p])), [products]);
  const valid = ids.filter(i => byId.has(i));
  return (
    <div>
      {valid.length === 0 ? <p className="rounded-lg border border-dashed border-gray-200 py-8 text-center text-sm text-gray-500">{emptyText}</p> : (
        <Reorder.Group axis="y" values={valid} onReorder={onChange} className="space-y-1.5">
          {valid.map((id, i) => {
            const p = byId.get(id)!;
            return (
              <Reorder.Item key={id} value={id} className="flex cursor-grab items-center gap-3 rounded-lg border border-gray-200 bg-white px-2.5 py-2 shadow-sm active:cursor-grabbing active:shadow-md" whileDrag={{ scale: 1.02 }}>
                <GripVertical className="h-4 w-4 shrink-0 text-gray-300" />
                <span className="w-5 text-xs tabular-nums text-gray-400">{i + 1}</span>
                <Thumb src={p.image} />
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-1 text-sm font-medium text-gray-800">{p.title}</span>
                  <span className="text-xs text-gray-500">{p.price != null ? brl(p.price) : '—'}{p.status !== 'active' && ' · não ativo'}</span>
                </span>
                <button type="button" onPointerDown={e => e.stopPropagation()} onClick={() => onChange(valid.filter(x => x !== id))} className="grid h-8 w-8 place-items-center rounded-lg text-gray-400 hover:bg-red-50 hover:text-red-600" aria-label={`Remover ${p.title}`}>
                  <X className="h-4 w-4" />
                </button>
              </Reorder.Item>
            );
          })}
        </Reorder.Group>
      )}
      <Button className="mt-3" size="sm" onClick={() => setOpen(true)}><Plus className="h-4 w-4" /> Escolher produtos</Button>
      <ProductPickerModal open={open} onClose={() => setOpen(false)} products={products} selected={valid}
        onConfirm={sel => onChange([...valid.filter(i => sel.includes(i)), ...sel.filter(i => !valid.includes(i))])} />
    </div>
  );
}
