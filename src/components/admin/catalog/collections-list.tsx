'use client';
// Collections as a draggable tree: drag up/down to reorder, drag right/left to put inside / take out of another collection.
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AnimatePresence, animate, motion, useMotionValue } from 'motion/react';
import { ChevronDown, ChevronRight, ExternalLink, Eye, EyeOff, FolderTree, GripVertical, Plus, Search, X } from 'lucide-react';
import { reorderCollectionsAction } from '@/lib/admin/catalog/actions';
import { toggleCollectionVisibilityAction } from '@/lib/admin/actions/collections';
import type { CollectionRow } from '@/lib/admin/catalog/queries';
import { btn, cx, inputCls } from '../ui/basic';
import { useRunAction } from '../ui/controls';
import { Pill } from './ui';

const INDENT = 28;
const MAX_DEPTH = 3;
type Filter = 'all' | 'visible' | 'hidden' | 'empty';
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const STATE: Record<CollectionRow['state'], { label: string; short: string; tone: 'green' | 'gray' | 'orange' }> = {
  visible: { label: 'Visível na loja', short: 'Visível', tone: 'green' },
  hidden: { label: 'Oculta', short: 'Oculta', tone: 'gray' },
  'parent-hidden': { label: 'Oculta (coleção mãe oculta)', short: 'Mãe oculta', tone: 'gray' },
  empty: { label: 'Sem produtos: não aparece no menu', short: 'Sem produtos', tone: 'orange' },
};

/** Rebuilds depth/path from parentId, keeping the given order (parents before children). */
function rebuild(list: CollectionRow[]): CollectionRow[] {
  const byId = new Map(list.map(r => [r.id, r]));
  const kids = new Map<number | null, CollectionRow[]>();
  for (const r of list) kids.set(r.parentId, [...(kids.get(r.parentId) ?? []), r]);
  const out: CollectionRow[] = [];
  const walk = (pid: number | null, depth: number, prefix: string) => {
    for (const r of kids.get(pid) ?? []) { out.push({ ...r, depth, path: `${prefix}/${r.handle}/` }); walk(r.id, depth + 1, `${prefix}/${r.handle}`); }
  };
  walk(null, 0, '');
  for (const r of list) if (!out.some(o => o.id === r.id)) out.push({ ...r, parentId: byId.has(r.parentId ?? -1) ? r.parentId : null });
  return out;
}

export function CollectionsList({ rows: serverRows }: { rows: CollectionRow[] }) {
  const router = useRouter();
  const { run, pending } = useRunAction();
  const [rows, setRows] = useState(serverRows);
  const [last, setLast] = useState(serverRows);
  if (serverRows !== last) { setLast(serverRows); setRows(serverRows); }
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [collapsed, setCollapsed] = useState<number[]>([]);

  const childrenOf = useMemo(() => {
    const m = new Map<number, number>();
    for (const r of rows) if (r.parentId != null) m.set(r.parentId, (m.get(r.parentId) ?? 0) + 1);
    return m;
  }, [rows]);
  const counts = useMemo(() => ({
    all: rows.length, visible: rows.filter(r => r.state === 'visible').length,
    hidden: rows.filter(r => r.state === 'hidden' || r.state === 'parent-hidden').length, empty: rows.filter(r => r.state === 'empty').length,
  }), [rows]);

  const flat = !!q.trim() || filter !== 'all';
  const shown = useMemo(() => {
    if (flat) {
      const nq = norm(q.trim());
      return rows.filter(r => (!nq || norm(r.title).includes(nq) || r.handle.includes(nq))
        && (filter === 'all' || (filter === 'visible' && r.state === 'visible') || (filter === 'hidden' && (r.state === 'hidden' || r.state === 'parent-hidden')) || (filter === 'empty' && r.state === 'empty')));
    }
    const hiddenUnder = new Set<number>();
    for (const r of rows) if (r.parentId != null && (collapsed.includes(r.parentId) || hiddenUnder.has(r.parentId))) hiddenUnder.add(r.id);
    return rows.filter(r => !hiddenUnder.has(r.id));
  }, [rows, q, filter, flat, collapsed]);

  const drag = useTreeDrag(shown, rows, next => {
    const prev = rows;
    const built = rebuild(next);
    setRows(built);
    run(() => reorderCollectionsAction(built.map(r => ({ id: r.id, parentId: r.parentId }))), { onError: () => { setRows(prev); router.refresh(); } });
  }, flat);

  const tabs: { value: Filter; label: string; n: number }[] = [
    { value: 'all', label: 'Todas', n: counts.all },
    { value: 'visible', label: 'Aparecem na loja', n: counts.visible },
    { value: 'hidden', label: 'Escondidas', n: counts.hidden },
    { value: 'empty', label: 'Sem produtos', n: counts.empty },
  ];
  const cols = 'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 sm:grid-cols-[minmax(0,1fr)_96px_190px_76px]';

  return (
    <>
      {/* tabs (Shopify-like) */}
      <div className="flex gap-1 overflow-x-auto border-b border-gray-200 px-2 pt-1 sm:px-3">
        {tabs.map(t => {
          const on = filter === t.value;
          return (
            <button key={t.value} type="button" onClick={() => setFilter(t.value)}
              className={cx('relative flex shrink-0 items-center gap-1.5 px-3 py-3 text-sm font-medium transition', on ? 'text-gray-900' : 'text-gray-500 hover:text-gray-800')}>
              {t.label}
              <span className={cx('rounded-full px-1.5 py-px text-[11px] tabular-nums', on ? 'bg-gray-900 text-white' : 'bg-gray-100 text-gray-600')}>{t.n}</span>
              {on && <motion.span layoutId="col-tab" className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-gray-900" />}
            </button>
          );
        })}
      </div>
      <div className="border-b border-gray-100 p-3 sm:px-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Procurar coleção pelo nome" aria-label="Procurar coleção" className={inputCls + ' !h-11 pl-9 pr-9 text-[15px]'} />
          {q && <button type="button" onClick={() => setQ('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700" aria-label="Limpar busca"><X className="h-4 w-4" /></button>}
        </div>
      </div>

      {/* header row */}
      <div className={cx(cols, 'hidden border-b border-gray-100 bg-gray-50/80 px-4 py-2.5 text-xs font-medium text-gray-500 sm:grid')}>
        <span className={!flat ? 'pl-[68px]' : 'pl-[56px]'}>Coleção</span>
        <span className="text-right">Produtos</span>
        <span>Na loja</span>
        <span />
      </div>

      {shown.length === 0 ? (
        <div className="px-6 py-14 text-center">
          <p className="text-base font-semibold text-gray-900">Nenhuma coleção aqui</p>
          <p className="mt-1 text-sm text-gray-500">Tente outro nome ou clique em “Todas”.</p>
        </div>
      ) : (
        <ul ref={drag.containerRef} className={cx('relative', pending && 'cursor-progress')}>
          {drag.order.map(r => {
            const active = drag.activeId === r.id;
            const depth = active ? drag.depth : r.depth;
            const kids = childrenOf.get(r.id) ?? 0;
            const st = STATE[r.state];
            const parent = r.parentId != null ? rows.find(x => x.id === r.parentId) : null;
            return (
              <motion.li key={r.id} ref={drag.bindRef(r.id)} onPointerDown={drag.onPointerDown(r.id)}
                layout={active ? false : 'position'} transition={{ type: 'spring', stiffness: 520, damping: 42 }}
                style={active ? { y: drag.y, zIndex: 20 } : undefined}
                className={cx('relative border-b border-gray-100 bg-white last:border-0', !flat && 'sm:cursor-grab', active && 'cursor-grabbing rounded-xl border-transparent shadow-2xl ring-1 ring-[#7a2e3f]/40')}>
                <div className={cx(cols, 'group px-2 py-2.5 transition sm:px-4', !active && 'hover:bg-gray-50/80')}>
                  <div className="flex min-w-0 items-center gap-2 sm:gap-3">
                    {!flat && (
                      <button type="button" data-drag-handle aria-label={`Arrastar ${r.title} (ou use as setas do teclado)`} onKeyDown={drag.onKey(r.id)} title="Arraste para mudar a ordem"
                        className="grid h-9 w-6 shrink-0 touch-none place-items-center rounded-md text-gray-300 transition hover:bg-gray-100 hover:text-gray-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7a2e3f]/40">
                        <GripVertical className="h-4 w-4" />
                      </button>
                    )}
                    <motion.span className="flex shrink-0 items-center" animate={{ width: flat ? 0 : depth * INDENT }} transition={{ type: 'spring', stiffness: 500, damping: 40 }}>
                      {!flat && depth > 0 && <span className="ml-auto mr-1 h-5 w-3 rounded-bl-md border-b-2 border-l-2 border-gray-200" />}
                    </motion.span>
                    <Cover row={r} />
                    <div className="min-w-0 flex-1">
                      <span className="flex items-center gap-1">
                        <Link href={`/admin/colecoes/${r.id}/`} draggable={false}
                          className={cx('line-clamp-1 text-[15px] hover:underline', depth === 0 ? 'font-semibold text-gray-900' : 'font-medium text-gray-800')}>{r.title}</Link>
                        {!flat && kids > 0 && (
                          <button type="button" onClick={() => setCollapsed(c => (c.includes(r.id) ? c.filter(x => x !== r.id) : [...c, r.id]))}
                            className="grid h-6 w-6 shrink-0 place-items-center rounded text-gray-400 hover:bg-gray-100 hover:text-gray-700" aria-label={collapsed.includes(r.id) ? 'Mostrar subcoleções' : 'Esconder subcoleções'}>
                            {collapsed.includes(r.id) ? <ChevronRight className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                          </button>
                        )}
                      </span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gray-500">
                        {parent ? <span className="truncate">dentro de {parent.title}</span> : kids > 0 ? <span>{kids} subcoleç{kids === 1 ? 'ão' : 'ões'}</span> : <span>No menu principal</span>}
                        <span className="tabular-nums sm:hidden">· {r.total} produto{r.total === 1 ? '' : 's'}</span>
                      </span>
                      <span className="mt-1 block sm:hidden"><Pill tone={st.tone} dot>{st.short}</Pill></span>
                    </div>
                  </div>
                  <span className="hidden text-right text-sm tabular-nums text-gray-700 sm:block">{r.total}</span>
                  <span className="hidden sm:block"><Pill tone={st.tone} dot>{st.label}</Pill></span>
                  <div className="flex shrink-0 items-center justify-end gap-0.5">
                    <button type="button" title={r.isVisible ? 'Esconder da loja' : 'Mostrar na loja'} aria-label={r.isVisible ? `Esconder ${r.title} da loja` : `Mostrar ${r.title} na loja`}
                      onClick={() => run(() => toggleCollectionVisibilityAction(r.id, !r.isVisible))}
                      className="grid h-9 w-9 place-items-center rounded-lg text-gray-400 transition hover:bg-gray-100 hover:text-gray-800 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100">
                      {r.isVisible ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                    </button>
                    {r.state === 'visible' ? (
                      <a href={r.path} target="_blank" rel="noreferrer" title="Ver na loja" aria-label={`Ver ${r.title} na loja`}
                        className="hidden h-9 w-9 place-items-center rounded-lg text-gray-400 transition hover:bg-gray-100 hover:text-gray-800 sm:grid sm:opacity-0 sm:group-hover:opacity-100">
                        <ExternalLink className="h-4 w-4" />
                      </a>
                    ) : <span className="hidden w-9 sm:block" />}
                  </div>
                </div>
                <AnimatePresence>
                  {active && drag.hint && (
                    <motion.span initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                      className="pointer-events-none absolute -bottom-3 z-30 rounded-md bg-gray-900 px-2 py-1 text-[11px] font-medium text-white shadow" style={{ left: depth * INDENT + 80 }}>
                      {drag.hint}
                    </motion.span>
                  )}
                </AnimatePresence>
              </motion.li>
            );
          })}
        </ul>
      )}
      {!flat && rows.length > 1 && (
        <p className="flex items-start gap-2 border-t border-gray-100 bg-gray-50/60 px-4 py-3 text-xs leading-relaxed text-gray-500">
          <GripVertical className="mt-px h-3.5 w-3.5 shrink-0" />
          <span><b className="font-medium text-gray-700">Dica:</b> segure o <GripVertical className="inline h-3 w-3" /> e arraste para mudar a ordem do menu da loja. Arraste para a direita para colocar uma coleção dentro de outra.</span>
        </p>
      )}
    </>
  );
}

function Cover({ row }: { row: CollectionRow }) {
  const cls = 'relative h-11 w-11 shrink-0 overflow-hidden rounded-lg bg-gray-100 ring-1 ring-gray-200/70';
  if (row.imageUrl) return <span className={cls}><Image src={row.imageUrl} alt="" fill sizes="44px" className="object-cover" draggable={false} /></span>;
  if (row.photos.length === 0) return <span className={cx(cls, 'grid place-items-center bg-[#dcaeb5]/20 text-[#7a2e3f]')}><FolderTree className="h-4 w-4" /></span>;
  if (row.photos.length < 4) return <span className={cls}><Image src={row.photos[0]} alt="" fill sizes="44px" className="object-cover" draggable={false} /></span>;
  return (
    <span className={cx(cls, 'grid grid-cols-2 gap-px bg-white')}>
      {row.photos.slice(0, 4).map((src, i) => <span key={i} className="relative"><Image src={src} alt="" fill sizes="22px" className="object-cover" draggable={false} /></span>)}
    </span>
  );
}

export function NewCollectionButton() {
  return <Link href="/admin/colecoes/nova/" className={btn('primary')}><Plus className="h-4 w-4" /> Nova coleção</Link>;
}

/* ---------------- tree drag ---------------- */

type TreeDrag = { id: number; pointerId: number; startX: number; startY: number; startTop: number; startDepth: number; clientX: number; clientY: number; active: boolean; raf: number };

function useTreeDrag(shown: CollectionRow[], all: CollectionRow[], commit: (rows: CollectionRow[]) => void, disabled: boolean) {
  const container = useRef<HTMLElement | null>(null);
  const els = useRef(new Map<number, HTMLElement>());
  const st = useRef<TreeDrag | null>(null);
  const [work, setWork] = useState<CollectionRow[] | null>(null);
  const workRef = useRef<CollectionRow[] | null>(null);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [depth, setDepth] = useState(0);
  const depthRef = useRef(0);
  const y = useMotionValue(0);
  const ctx = useRef({ shown, all, commit });
  useLayoutEffect(() => { ctx.current = { shown, all, commit }; });

  const descendantsOf = (id: number, rows: CollectionRow[]) => {
    const out = new Set<number>();
    let grew = true;
    while (grew) { grew = false; for (const r of rows) if (r.parentId != null && (r.parentId === id || out.has(r.parentId)) && !out.has(r.id)) { out.add(r.id); grew = true; } }
    return out;
  };

  const follow = () => {
    const d = st.current, el = d && els.current.get(d.id);
    if (!d || !el) return;
    y.set(d.clientY + window.scrollY - d.startY - (el.offsetTop - d.startTop));
  };
  useLayoutEffect(() => { if (st.current?.active) follow(); });

  const project = () => {
    const d = st.current, list = workRef.current, box = container.current;
    if (!d || !list || !box) return;
    // vertical: swap with the row under the pointer
    const py = d.clientY - box.getBoundingClientRect().top;
    let next = list;
    for (const r of list) {
      if (r.id === d.id) continue;
      const el = els.current.get(r.id);
      if (el && py >= el.offsetTop && py <= el.offsetTop + el.offsetHeight) {
        const from = list.findIndex(x => x.id === d.id), to = list.findIndex(x => x.id === r.id);
        next = [...list]; const [it] = next.splice(from, 1); next.splice(to, 0, it);
        break;
      }
    }
    // horizontal: depth between the neighbours' limits
    const i = next.findIndex(x => x.id === d.id);
    const prev = next[i - 1], after = next[i + 1];
    const max = Math.min(MAX_DEPTH, prev ? prev.depth + (prev.id === d.id ? 0 : 1) : 0);
    const min = after ? Math.min(after.depth, max) : 0;
    const want = d.startDepth + Math.round((d.clientX + window.scrollX - d.startX) / INDENT);
    const nd = Math.max(min, Math.min(max, want));
    if (next !== list) { workRef.current = next; setWork(next); }
    if (nd !== depthRef.current) { depthRef.current = nd; setDepth(nd); }
  };

  const onMove = (e: PointerEvent) => {
    const d = st.current;
    if (!d || e.pointerId !== d.pointerId) return;
    d.clientX = e.clientX; d.clientY = e.clientY;
    if (!d.active) {
      if (Math.hypot(e.clientX + window.scrollX - d.startX, e.clientY + window.scrollY - d.startY) < 6) return;
      d.active = true;
      const hide = descendantsOf(d.id, ctx.current.all);
      workRef.current = ctx.current.shown.filter(r => !hide.has(r.id));
      setWork(workRef.current);
      setActiveId(d.id);
      depthRef.current = d.startDepth; setDepth(d.startDepth);
      document.body.style.userSelect = 'none';
      const loop = () => {
        const s = st.current;
        if (!s?.active) return;
        const edge = 72, h = window.innerHeight;
        const speed = s.clientY < edge ? -Math.ceil((edge - s.clientY) / 5) : s.clientY > h - edge ? Math.ceil((s.clientY - (h - edge)) / 5) : 0;
        if (speed) { window.scrollBy(0, speed); follow(); project(); }
        s.raf = requestAnimationFrame(loop);
      };
      d.raf = requestAnimationFrame(loop);
    }
    e.preventDefault();
    follow();
    project();
  };

  const finish = (d: TreeDrag) => {
    const { all, commit: save } = ctx.current;
    const list = workRef.current ?? [];
    const i = list.findIndex(x => x.id === d.id);
    const nd = depthRef.current;
    // parent = nearest previous row one level up
    let parentId: number | null = null;
    for (let j = i - 1; j >= 0; j--) if (list[j].depth === nd - 1) { parentId = list[j].id; break; } else if (list[j].depth < nd - 1) break;
    const old = all.find(r => r.id === d.id)!;
    const changed = parentId !== old.parentId || list.map(r => r.id).join() !== ctx.current.shown.filter(r => list.some(x => x.id === r.id)).map(r => r.id).join();
    if (!changed) return;
    // rank: visible rows by their new place; hidden ones keep their old place (siblings are hidden together)
    const rank = new Map<number, number>();
    list.forEach((r, k) => rank.set(r.id, k));
    const oldIndex = new Map(all.map((r, k) => [r.id, k]));
    const withParent = all.map(r => (r.id === d.id ? { ...r, parentId } : r));
    const kids = new Map<number | null, CollectionRow[]>();
    for (const r of withParent) kids.set(r.parentId, [...(kids.get(r.parentId) ?? []), r]);
    const ordered: CollectionRow[] = [];
    const walk = (pid: number | null) => {
      const children = [...(kids.get(pid) ?? [])].sort((a, b) => (rank.get(a.id) ?? 1e6 + oldIndex.get(a.id)!) - (rank.get(b.id) ?? 1e6 + oldIndex.get(b.id)!));
      for (const c of children) { ordered.push(c); walk(c.id); }
    };
    walk(null);
    save(ordered);
  };

  const onUp = (e: PointerEvent) => {
    const d = st.current;
    if (!d || e.pointerId !== d.pointerId) return;
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
    st.current = null;
    if (!d.active) return;
    cancelAnimationFrame(d.raf);
    document.body.style.userSelect = '';
    const stop = (ev: MouseEvent) => { ev.stopPropagation(); ev.preventDefault(); };
    window.addEventListener('click', stop, { capture: true, once: true });
    setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 50);
    if (e.type === 'pointerup') finish(d);
    workRef.current = null;
    setWork(null);
    animate(y, 0, { type: 'spring', stiffness: 500, damping: 40 }).then(() => setActiveId(k => (k === d.id ? null : k)));
  };

  const hint = (() => {
    if (activeId == null || !work) return '';
    const i = work.findIndex(x => x.id === activeId);
    if (depth === 0) return 'No menu principal';
    for (let j = i - 1; j >= 0; j--) if (work[j].depth === depth - 1) return `Dentro de “${work[j].title}”`;
    return '';
  })();

  return {
    order: work ?? shown,
    activeId, depth, y, hint,
    containerRef: (el: HTMLElement | null) => { container.current = el; },
    bindRef: (id: number) => (el: HTMLElement | null) => { if (el) els.current.set(id, el); else els.current.delete(id); },
    onPointerDown: (id: number) => (e: React.PointerEvent) => {
      if (disabled || e.button !== 0 || st.current) return;
      const t = e.target as Element;
      const handle = t.closest('[data-drag-handle]');
      if (!handle && t.closest('button, input, [data-no-drag]')) return;
      if (e.pointerType !== 'mouse' && !handle) return;
      const el = els.current.get(id);
      const row = shown.find(r => r.id === id);
      if (!el || !row) return;
      if (!handle) e.preventDefault(); // links: avoid native link drag
      st.current = { id, pointerId: e.pointerId, startX: e.pageX, startY: e.pageY, startTop: el.offsetTop, startDepth: row.depth, clientX: e.clientX, clientY: e.clientY, active: false, raf: 0 };
      window.addEventListener('pointermove', onMove, { passive: false });
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    },
    /** keyboard: ↑/↓ move among siblings, →/← change level */
    onKey: (id: number) => (e: React.KeyboardEvent) => {
      if (disabled) return;
      const list = ctx.current.all;
      const me = list.find(r => r.id === id);
      if (!me) return;
      const siblings = list.filter(r => r.parentId === me.parentId);
      const si = siblings.findIndex(r => r.id === id);
      let next: CollectionRow[] | null = null;
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        const sj = si + (e.key === 'ArrowUp' ? -1 : 1);
        if (sj < 0 || sj >= siblings.length) return;
        const order = [...siblings]; [order[si], order[sj]] = [order[sj], order[si]];
        const rank = new Map(order.map((r, k) => [r.id, k]));
        next = [...list].sort((a, b) => (a.parentId === me.parentId && b.parentId === me.parentId ? rank.get(a.id)! - rank.get(b.id)! : 0));
        next = rebuildOrder(next, me.parentId, order);
      } else if (e.key === 'ArrowRight' && si > 0 && me.depth < MAX_DEPTH) {
        next = list.map(r => (r.id === id ? { ...r, parentId: siblings[si - 1].id } : r));
      } else if (e.key === 'ArrowLeft' && me.parentId != null) {
        const parent = list.find(r => r.id === me.parentId);
        next = list.map(r => (r.id === id ? { ...r, parentId: parent?.parentId ?? null } : r));
      } else return;
      e.preventDefault();
      ctx.current.commit(next);
    },
  };
}

/** Puts `siblings` (children of `pid`) in the given order, keeping everything else. */
function rebuildOrder(list: CollectionRow[], pid: number | null, siblings: CollectionRow[]) {
  const kids = new Map<number | null, CollectionRow[]>();
  for (const r of list) kids.set(r.parentId, [...(kids.get(r.parentId) ?? []), r]);
  kids.set(pid, siblings);
  const out: CollectionRow[] = [];
  const walk = (p: number | null) => { for (const c of kids.get(p) ?? []) { out.push(c); walk(c.id); } };
  walk(null);
  return out;
}
