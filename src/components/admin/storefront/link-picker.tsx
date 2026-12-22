'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronDown, FileText, FolderTree, Home, Package, Search } from 'lucide-react';
import { linkTargetsAction, type LinkTarget } from '@/lib/admin/actions/storefront';
import { cx, inputCls } from '../ui/basic';
import { Spinner } from '../ui/controls';

let cache: LinkTarget[] | null = null;
const ICON = { collection: FolderTree, page: FileText, product: Package, fixed: Home };
const GROUP = { fixed: 'Atalhos', collection: 'Coleções', page: 'Páginas', product: 'Produtos' };
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** URL input with a "choose" dropdown listing collections, pages and products. */
export function LinkPicker({ value, onChange, onPick, placeholder = '/caminho/ ou https://…' }: { value: string; onChange: (url: string) => void; onPick?: (t: LinkTarget) => void; placeholder?: string }) {
  const [open, setOpen] = useState(false);
  const [targets, setTargets] = useState<LinkTarget[] | null>(cache);
  const [q, setQ] = useState('');
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open || targets) return;
    linkTargetsAction().then(r => { if (r?.ok && r.data) { cache = r.data; setTargets(r.data); } });
  }, [open, targets]);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);
  const filtered = useMemo(() => (targets ?? []).filter(t => !q || norm(t.title).includes(norm(q)) || t.url.includes(norm(q))), [targets, q]);
  const current = targets?.find(t => t.url === value);

  return (
    <div ref={box} className="relative">
      <div className="flex gap-1.5">
        <input value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} className={inputCls + ' font-mono text-xs'} aria-label="Link" />
        <button type="button" onClick={() => setOpen(o => !o)} className="flex h-10 shrink-0 items-center gap-1 rounded-lg border border-gray-200 bg-white px-3 text-xs font-medium text-gray-700 shadow-sm hover:bg-gray-50">
          Escolher <ChevronDown className={cx('h-3.5 w-3.5 transition', open && 'rotate-180')} />
        </button>
      </div>
      {current && <p className="mt-1 text-[11px] text-gray-500">→ {GROUP[current.kind].replace(/s$/, '')}: {current.title}</p>}
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.12 }}
            className="relative z-10 mt-1.5 w-full overflow-hidden rounded-xl border border-gray-200 bg-white shadow-lg">
            <div className="relative border-b border-gray-100 p-2">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
              <input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar coleção, página ou produto" className={inputCls + ' !h-9 pl-8 text-xs'} />
            </div>
            <div className="max-h-60 overflow-y-auto p-1">
              {!targets ? <div className="grid place-items-center py-8"><Spinner className="text-gray-400" /></div> : filtered.length === 0 ? <p className="py-6 text-center text-xs text-gray-500">Nada encontrado.</p> : (
                (['fixed', 'collection', 'page', 'product'] as const).map(kind => {
                  const items = filtered.filter(t => t.kind === kind);
                  if (!items.length) return null;
                  const Icon = ICON[kind];
                  return (
                    <div key={kind} className="mb-1">
                      <p className="px-2 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wider text-gray-400">{GROUP[kind]}</p>
                      {items.slice(0, kind === 'product' ? 30 : 100).map(t => (
                        <button key={t.kind + t.url} type="button" onClick={() => { onChange(t.url); onPick?.(t); setOpen(false); setQ(''); }}
                          className={cx('flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-gray-50', value === t.url && 'bg-[#dcaeb5]/20')}
                          style={{ paddingLeft: 8 + (t.depth ?? 0) * 14 }}>
                          <Icon className="h-3.5 w-3.5 shrink-0 text-gray-400" />
                          <span className="min-w-0 flex-1 truncate text-gray-800">{t.title}</span>
                          <span className="max-w-32 truncate font-mono text-[10px] text-gray-400">{t.url}</span>
                        </button>
                      ))}
                    </div>
                  );
                })
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
