'use client';
// "Adicionar produtos" modal: search, collection filter, thumbnails, multi-select. Products already added are marked.
import { useMemo, useState } from 'react';
import { CheckCircle2, FolderTree, PackageSearch, Search } from 'lucide-react';
import { brl } from '@/lib/money';
import type { CatalogProduct, CollectionChoice } from '@/lib/admin/catalog/queries';
import { cx, inputCls } from '../ui/basic';
import { Button, Checkbox } from '../ui/controls';
import { Modal } from '../ui/feedback';
import { Select, StatusPill, StockBadge, Thumb } from './ui';

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const LIMIT = 300;

export function ProductPicker({ open, onClose, products, collections, already, onAdd, title = 'Escolher produtos', initialQuery = '' }: {
  open: boolean; initialQuery?: string; onClose: () => void; products: CatalogProduct[]; collections: CollectionChoice[]; already: number[];
  onAdd: (ids: number[]) => void; title?: string;
}) {
  const [q, setQ] = useState('');
  const [col, setCol] = useState<number | null>(null);
  const [sel, setSel] = useState<number[]>([]);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) { setWasOpen(open); if (open) { setSel([]); setQ(initialQuery); setCol(null); } }

  const has = useMemo(() => new Set(already), [already]);
  const filtered = useMemo(() => {
    const nq = norm(q.trim());
    return products.filter(p => (!nq || norm(p.title).includes(nq) || p.handle.includes(nq)) && (col == null || p.collectionIds.includes(col)));
  }, [products, q, col]);
  const list = filtered.slice(0, LIMIT);
  const selectable = list.filter(p => !has.has(p.id));
  const allOn = selectable.length > 0 && selectable.every(p => sel.includes(p.id));
  const toggle = (id: number) => setSel(s => (s.includes(id) ? s.filter(x => x !== id) : [...s, id]));

  return (
    <Modal open={open} onClose={onClose} title={title} description="Toque nos produtos para marcar e depois clique em Adicionar." size="lg"
      footer={<>
        <span className="mr-auto self-center text-xs text-gray-500">{sel.length ? `${sel.length} selecionado${sel.length > 1 ? 's' : ''}` : 'Nenhum selecionado'}</span>
        <Button onClick={onClose}>Cancelar</Button>
        <Button variant="primary" disabled={!sel.length} onClick={() => { onAdd(sel); onClose(); }}>
          Adicionar{sel.length ? ` ${sel.length}` : ''}
        </Button>
      </>}>
      <div className="mb-3 flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input autoFocus value={q} onFocus={e => { const l = e.target.value.length; e.target.setSelectionRange(l, l); }} onChange={e => setQ(e.target.value)} placeholder="Pesquisar pelo nome" className={inputCls + ' !h-11 pl-9 text-[15px]'} aria-label="Buscar produto" />
        </div>
        <Select<number | null> className="sm:w-56" value={col} onChange={setCol} searchable label="Filtrar por coleção"
          icon={<FolderTree className="h-4 w-4 shrink-0 text-gray-400" />}
          options={[{ value: null, label: 'Todas as coleções' }, ...collections.map(c => ({ value: c.id, label: c.title, depth: c.depth }))]} />
      </div>
      {selectable.length > 0 && (
        <label className="mb-1 flex cursor-pointer items-center gap-2.5 px-2 py-1.5 text-xs font-medium text-gray-600">
          <Checkbox checked={allOn} indeterminate={!allOn && selectable.some(p => sel.includes(p.id))}
            onChange={on => setSel(s => (on ? [...new Set([...s, ...selectable.map(p => p.id)])] : s.filter(id => !selectable.some(p => p.id === id))))} />
          Selecionar todos os {selectable.length} da lista
        </label>
      )}
      <ul className="-mx-2 max-h-[52dvh] overflow-y-auto overscroll-contain">
        {list.map(p => {
          const added = has.has(p.id);
          const on = added || sel.includes(p.id);
          return (
            <li key={p.id}>
              <button type="button" disabled={added} onClick={() => toggle(p.id)}
                className={cx('flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition', added ? 'cursor-default opacity-70' : 'hover:bg-gray-50', !added && on && 'bg-[#dcaeb5]/15 hover:bg-[#dcaeb5]/20')}>
                <Checkbox checked={on} onChange={() => {}} className="pointer-events-none" />
                <Thumb src={p.image} className="h-14 w-11" sizes="44px" />
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-1 text-sm font-medium text-gray-900">{p.title}</span>
                  <span className="mt-0.5 flex flex-wrap items-center gap-1.5">
                    <span className="text-xs tabular-nums text-gray-600">{p.price != null ? brl(p.price) : 'Sem preço'}</span>
                    <StockBadge stock={p.stock} untracked={p.untracked} compact />
                    {p.status !== 'active' && <StatusPill status={p.status} />}
                  </span>
                </span>
                {added && <span className="flex shrink-0 items-center gap-1 text-xs font-medium text-[#66253a]"><CheckCircle2 className="h-4 w-4" /> <span className="hidden sm:inline">Já na coleção</span></span>}
              </button>
            </li>
          );
        })}
        {list.length === 0 && (
          <li className="flex flex-col items-center py-12 text-center">
            <PackageSearch className="mb-2 h-8 w-8 text-gray-300" />
            <p className="text-sm font-medium text-gray-700">Nenhum produto encontrado</p>
            <p className="text-xs text-gray-500">Tente outro nome ou tire o filtro de coleção.</p>
          </li>
        )}
        {filtered.length > LIMIT && <li className="py-3 text-center text-xs text-gray-500">Mostrando {LIMIT} de {filtered.length}. Use a busca para achar o resto.</li>}
      </ul>
    </Modal>
  );
}
