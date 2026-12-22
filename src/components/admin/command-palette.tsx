'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import { CornerDownLeft, FileText, LoaderCircle, Package, Plus, Search, ShoppingBag, User } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { quickSearchAction, type SearchHit } from '@/lib/admin/actions/search';
import { cx } from './ui/basic';

export type PaletteLink = { href: string; label: string; icon: LucideIcon; group: string; keywords?: string };

const HIT_ICON: Record<SearchHit['kind'], LucideIcon> = { order: ShoppingBag, product: Package, customer: User };
const HIT_GROUP: Record<SearchHit['kind'], string> = { order: 'Pedidos', product: 'Produtos', customer: 'Clientes' };
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Ctrl/Cmd+K palette: jump to any screen, or search orders, products and customers. */
export function CommandPalette({ open, onClose, links }: { open: boolean; onClose: () => void; links: PaletteLink[] }) {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const seq = useRef(0);

  useEffect(() => { if (open) { setQ(''); setHits([]); setActive(0); } }, [open]);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setHits([]); setLoading(false); return; }
    const my = ++seq.current;
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const r = await quickSearchAction(term);
        if (my === seq.current) setHits(r?.ok ? r.data ?? [] : []);
      } finally { if (my === seq.current) setLoading(false); }
    }, 180);
    return () => clearTimeout(t);
  }, [q]);

  const items = useMemo(() => {
    const t = norm(q.trim());
    const nav = links.filter(l => !t || norm(`${l.label} ${l.group} ${l.keywords ?? ''}`).includes(t)).slice(0, t ? 6 : 50);
    const fromHits = hits.map(h => ({ href: h.href, label: h.title, sub: h.sub, icon: HIT_ICON[h.kind], group: HIT_GROUP[h.kind] }));
    return [...fromHits, ...nav.map(l => ({ href: l.href, label: l.label, sub: '', icon: l.icon, group: l.group }))];
  }, [q, hits, links]);

  useEffect(() => { setActive(0); }, [items.length, q]);

  const go = useCallback((href: string) => { onClose(); router.push(href); }, [onClose, router]);

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-idx="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(a => Math.min(items.length - 1, a + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => Math.max(0, a - 1)); }
    else if (e.key === 'Enter') { e.preventDefault(); const it = items[active]; if (it) go(it.href); }
    else if (e.key === 'Escape') onClose();
  };

  let lastGroup = '';
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[95] flex items-start justify-center px-3 pt-[12vh]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }}>
          <div className="absolute inset-0 bg-gray-900/40 backdrop-blur-[2px]" onClick={onClose} />
          <motion.div role="dialog" aria-modal="true" aria-label="Busca rápida"
            initial={{ opacity: 0, scale: 0.97, y: -8 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.97, y: -8 }} transition={{ type: 'spring', stiffness: 500, damping: 36 }}
            className="relative w-full max-w-xl overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-black/5">
            <div className="flex items-center gap-3 border-b border-gray-100 px-4">
              {loading ? <LoaderCircle className="h-5 w-5 animate-spin text-gray-400" /> : <Search className="h-5 w-5 text-gray-400" />}
              <input autoFocus value={q} onChange={e => setQ(e.target.value)} onKeyDown={onKey} placeholder="Buscar pedido, produto, cliente ou tela…"
                className="h-14 flex-1 bg-transparent text-[15px] text-gray-900 outline-none placeholder:text-gray-400" aria-label="Buscar" role="combobox" aria-expanded aria-controls="cmdk-list" />
              <kbd className="hidden rounded-md border border-gray-200 px-1.5 py-0.5 text-[11px] text-gray-500 sm:block">Esc</kbd>
            </div>
            <div ref={listRef} id="cmdk-list" role="listbox" className="max-h-[min(60vh,420px)] overflow-y-auto p-2">
              {items.length === 0 && !loading && (
                <div className="px-4 py-10 text-center">
                  <Search className="mx-auto h-8 w-8 text-gray-300" />
                  <p className="mt-2 text-sm text-gray-600">Nada encontrado para “{q}”.</p>
                  <p className="text-xs text-gray-400">Tente o número do pedido, o nome da cliente ou do produto.</p>
                </div>
              )}
              {items.map((it, i) => {
                const header = it.group !== lastGroup ? it.group : null;
                lastGroup = it.group;
                const Icon = it.icon;
                return (
                  <div key={`${it.group}-${it.href}-${i}`}>
                    {header && <p className="px-2.5 pb-1 pt-2.5 text-[11px] font-semibold uppercase tracking-wide text-gray-400">{header}</p>}
                    <button type="button" data-idx={i} role="option" aria-selected={i === active} onMouseMove={() => setActive(i)} onClick={() => go(it.href)}
                      className={cx('flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors', i === active ? 'bg-[#dcaeb5]/25' : 'hover:bg-gray-50')}>
                      <span className={cx('grid h-8 w-8 shrink-0 place-items-center rounded-lg', i === active ? 'bg-white text-[#5a1f2d] shadow-sm' : 'bg-gray-100 text-gray-500')}><Icon className="h-4 w-4" /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-gray-900">{it.label}</span>
                        {it.sub && <span className="block truncate text-xs text-gray-500">{it.sub}</span>}
                      </span>
                      {i === active && <CornerDownLeft className="h-3.5 w-3.5 text-gray-400" />}
                    </button>
                  </div>
                );
              })}
            </div>
            <div className="hidden items-center gap-4 border-t border-gray-100 bg-gray-50/70 px-4 py-2 text-[11px] text-gray-500 sm:flex">
              <span><kbd className="font-sans">↑↓</kbd> navegar</span><span><kbd className="font-sans">Enter</kbd> abrir</span><span className="ml-auto">Dica: digite o número do pedido</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export const CREATE_LINKS: PaletteLink[] = [
  { href: '/admin/produtos/novo/', label: 'Novo produto', icon: Plus, group: 'Criar', keywords: 'adicionar cadastrar' },
  { href: '/admin/cupons/novo/', label: 'Novo cupom', icon: Plus, group: 'Criar', keywords: 'desconto cupom' },
  { href: '/admin/colecoes/nova/', label: 'Nova coleção', icon: Plus, group: 'Criar', keywords: 'categoria' },
  { href: '/admin/loja/paginas/nova/', label: 'Nova página', icon: FileText, group: 'Criar' },
];
