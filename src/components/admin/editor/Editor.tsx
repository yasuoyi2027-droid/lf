'use client';
// "Personalizar loja": the visual theme editor. Left: the parts of the page and their options. Center: the real store
// in an iframe (preview mode, showing the draft). Every change is saved by itself (draft); "Publicar" puts it live.
import { useCallback, useEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft, Check, CloudAlert, Ellipsis, ExternalLink, History, LoaderCircle, Monitor, MousePointerClick, Redo2, RotateCcw, Rocket, Smartphone, Undo2, ChevronUp,
} from 'lucide-react';
import { AREAS, HOME_TYPES, allSections, findSection, isTemplateKey, listOf, makeSection, withList, type ListKey, type SectionType, type ThemeDoc } from '@/lib/theme/schema';
import { discardDraftAction, listVersionsAction, publishAction, restoreVersionAction, saveDraftAction } from '@/lib/theme/actions';
import { useConfirm, useToast } from '@/components/admin/ui/feedback';
import { EditorDataProvider, type EditorData } from './context';
import { AddSectionModal, PageSelector, Tour, VersionsDrawer } from './extras';
import {
  BlockPanel, FooterPanel, HeaderPanel, PagePanel, RootPanel, SectionPanel, TemplatePanel, ThemePanel, WhatsAppPanel, type PanelCtx,
} from './panels';
import { AnnouncementPanel } from './announcement-panel';
import { Popover, cx } from './ui';
import { pathOf, type PageSel, type View } from './types';

/* ---------------- history (undo / redo) ---------------- */

type Hist = { doc: ThemeDoc; past: ThemeDoc[]; future: ThemeDoc[]; key?: string; at: number };
type Act = { t: 'update'; fn: (d: ThemeDoc) => ThemeDoc; key?: string; now: number } | { t: 'undo' } | { t: 'redo' } | { t: 'reset'; doc: ThemeDoc } | { t: 'replace'; doc: ThemeDoc };

function reducer(s: Hist, a: Act): Hist {
  switch (a.t) {
    case 'update': {
      const doc = a.fn(s.doc);
      if (doc === s.doc) return s;
      // typing in the same field within a moment = one undo step
      const merge = a.key && a.key === s.key && a.now - s.at < 1200;
      return { doc, past: merge ? s.past : [...s.past.slice(-99), s.doc], future: [], key: a.key, at: a.now };
    }
    case 'undo': return s.past.length ? { doc: s.past[s.past.length - 1], past: s.past.slice(0, -1), future: [s.doc, ...s.future], at: 0 } : s;
    case 'redo': return s.future.length ? { doc: s.future[0], past: [...s.past, s.doc], future: s.future.slice(1), at: 0 } : s;
    case 'reset': return { doc: a.doc, past: [], future: [], at: 0 };
    case 'replace': return { ...s, doc: a.doc, at: 0 };
  }
}

const depth = (v: View) => (v.k === 'root' ? 0 : v.k === 'block' ? 2 : 1);
const previewId = (v: View): string | null =>
  v.k === 'section' || v.k === 'block' ? v.id : v.k === 'announcement' || v.k === 'header' || v.k === 'footer' ? v.k : v.k === 'template' ? v.t : v.k === 'page' ? `page-${v.id}` : null;

const subscribeMq = (cb: () => void) => { const m = matchMedia('(min-width: 1024px)'); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb); };

type Props = {
  initial: ThemeDoc;
  published: ThemeDoc;
  data: Omit<EditorData, 'swatches' | 'library'>;
  focus?: string;
  focusPage?: number;
  /** opens on another page of the store: "checkout", "cart", "tracking"… */
  focusOn?: PageSel;
};

export function ThemeEditor({ initial, published: initialPublished, data, focus, focusPage, focusOn }: Props) {
  const toast = useToast();
  const confirm = useConfirm();
  const [h, dispatch] = useReducer(reducer, { doc: initial, past: [], future: [], at: 0 });
  const doc = h.doc;
  const [published, setPublished] = useState(initialPublished);
  const update = useCallback((fn: (d: ThemeDoc) => ThemeDoc, key?: string) => dispatch({ t: 'update', fn, key, now: Date.now() }), []);
  const wide = useSyncExternalStore(subscribeMq, () => matchMedia('(min-width: 1024px)').matches, () => true);

  /* ---------- what is open ---------- */
  const startPage = focusPage ? data.pages.find(x => x.id === focusPage) : undefined;
  const [view, setViewState] = useState<View>(() => {
    if (startPage) return { k: 'page', id: startPage.id };
    if (focus === 'theme') return { k: 'theme' };
    if (focus === 'header') return { k: 'header' };
    if (focus === 'footer') return { k: 'footer' };
    const s = focus ? initial.home.find(x => x.type === focus) : undefined;
    return s ? { k: 'section', id: s.id } : { k: 'root' };
  });
  const [dir, setDir] = useState(1);
  const [page, setPage] = useState<PageSel>(() => startPage ? { kind: 'page', id: startPage.id, handle: startPage.handle, title: startPage.title } : focusOn ?? { kind: 'home' });
  const pageRef = useRef(page);
  pageRef.current = page;
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [hovered, setHovered] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [adding, setAdding] = useState<ListKey | null>(null);
  const [versions, setVersions] = useState(false);
  const [tour, setTour] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [justPublished, setJustPublished] = useState(false);

  /* ---------- preview iframe ---------- */
  const frame = useRef<HTMLIFrameElement>(null);
  // a narrow preview area would show the phone layout of the store: render the computer view at 1280px and shrink it
  const stage = useRef<HTMLElement>(null);
  const [stageSize, setStageSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setStageSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const DESKTOP_W = 1280;
  const scale = device === 'desktop' && wide && stageSize.w > 0 && stageSize.w < DESKTOP_W ? stageSize.w / DESKTOP_W : 1;
  const [frameReady, setFrameReady] = useState(false);
  const framePath = useRef(pathOf(page));
  const [startSrc] = useState(() => `/admin/editor/preview/?path=${encodeURIComponent(pathOf(page))}`);
  const post = useCallback((m: Record<string, unknown>) => {
    frame.current?.contentWindow?.postMessage({ lf: 'editor', ...m }, location.origin);
  }, []);

  // Ask until the preview answers. If it never does, say why and offer a way out instead of spinning forever.
  const [frameError, setFrameError] = useState<{ text: string; detail: string } | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (frameReady) return;
    const hello = setInterval(() => post({ type: 'hello' }), 400);
    post({ type: 'hello' });
    const late = setTimeout(() => {
      let path = 'bloqueada', state = '', login = false;
      try {
        const w = frame.current?.contentWindow;
        path = w?.location.pathname ?? 'sem página'; state = w?.document.readyState ?? '';
        login = path.startsWith('/admin/login');
      } catch { /* the browser put its own error page there */ }
      setFrameError({ text: login ? 'Sua entrada no painel venceu. Entre de novo para editar a loja.' : 'A loja está demorando para aparecer aqui.', detail: `${path} ${state}`.trim() });
    }, 20_000);
    return () => { clearInterval(hello); clearTimeout(late); };
  }, [frameReady, attempt, post]);
  const retryFrame = () => {
    setFrameError(null); setAttempt(n => n + 1);
    if (frame.current) frame.current.src = `/admin/editor/preview/?path=${encodeURIComponent(pathOf(pageRef.current))}`;
  };

  const go = useCallback((v: View, opts?: { scroll?: boolean }) => {
    setViewState(prev => { setDir(depth(v) >= depth(prev) ? 1 : -1); return v; });
    const id = previewId(v);
    post({ type: 'select', id, scroll: !!opts?.scroll && !!id });
    post({ type: 'slide', id: v.k === 'block' ? v.blockId : null }); // banner carousels jump to the banner being edited
    if (!wide && v.k !== 'root') setSheetOpen(true);
  }, [post, wide]);

  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.origin !== location.origin || e.data?.lf !== 'preview') return;
      const d = e.data as { type: string; id?: string | null; path?: string };
      if (d.type === 'ready') {
        setFrameReady(true); setFrameError(null);
        framePath.current = d.path || '/';
        if (pageRef.current.kind === 'cart') post({ type: 'cart', open: true });
      } else if (d.type === 'hover') {
        setHovered(d.id ?? null);
      } else if (d.type === 'select' && d.id) {
        const id = d.id;
        const v: View = id === 'announcement' || id === 'header' || id === 'footer' ? { k: id }
          : isTemplateKey(id) ? { k: 'template', t: id }
            : id.startsWith('page-') ? { k: 'page', id: Number(id.slice(5)) } : { k: 'section', id };
        setViewState(prev => { setDir(depth(v) >= depth(prev) ? 1 : -1); return v; });
        setSheetOpen(true);
      }
    };
    addEventListener('message', onMsg);
    return () => removeEventListener('message', onMsg);
  }, [post]);

  const changePage = (p: PageSel) => {
    const was = pageRef.current;
    setPage(p);
    pageRef.current = p;
    setViewState({ k: 'root' });
    if (was.kind === 'cart' && p.kind !== 'cart') post({ type: 'cart', open: false });
    const path = pathOf(p);
    if (path === framePath.current) { if (p.kind === 'cart') post({ type: 'cart', open: true }); }
    else post({ type: 'navigate', path });
  };

  /* ---------- autosave ---------- */
  const [status, setStatus] = useState<'saved' | 'saving' | 'dirty' | 'error'>('saved');
  const saved = useRef(initial);
  const latest = useRef(doc);
  latest.current = doc;
  const running = useRef<Promise<void> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flush = useCallback(async (): Promise<boolean> => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    while (running.current) await running.current;
    const d = latest.current;
    if (d === saved.current) return true;
    setStatus('saving');
    let ok = false;
    running.current = (async () => {
      try {
        const r = await saveDraftAction(d);
        ok = r.ok;
        if (r.ok) { saved.current = d; post({ type: 'refresh' }); }
        else toast.error(r.error);
      } catch { ok = false; }
    })();
    await running.current;
    running.current = null;
    setStatus(!ok ? 'error' : latest.current === saved.current ? 'saved' : 'dirty');
    if (ok && latest.current !== saved.current) return flush();
    return ok;
  }, [post, toast]);

  useEffect(() => {
    if (doc === saved.current) return;
    setStatus('dirty');
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { void flush(); }, 400);
  }, [doc, flush]);

  // instant feedback for colors and the announcement bar (the refresh after saving confirms it)
  const g = doc.global;
  useEffect(() => {
    if (!frameReady) return;
    post({ type: 'vars', vars: { '--color-primary': g.colors.primary, '--color-primary-dark': g.colors.primaryDark, '--color-bg': g.colors.background, '--color-pink': g.colors.accentPink, '--color-adbar': g.announcement.bg } });
  }, [frameReady, post, g.colors, g.announcement.bg]);
  useEffect(() => { if (frameReady) post({ type: 'announcement', value: g.announcement }); }, [frameReady, post, g.announcement]);
  useEffect(() => { if (frameReady) post({ type: 'text', key: 'footer.legalText', value: g.footer.legalText }); }, [frameReady, post, g.footer.legalText]);

  // never lose work: warn when closing with unsaved changes
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (latest.current !== saved.current) { void flush(); e.preventDefault(); } };
    addEventListener('beforeunload', warn);
    return () => removeEventListener('beforeunload', warn);
  }, [flush]);

  // keyboard: Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z (not while typing in a field)
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, [contenteditable="true"]')) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); dispatch({ t: e.shiftKey ? 'redo' : 'undo' }); }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); dispatch({ t: 'redo' }); }
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);

  // first visit: short guided tour
  useEffect(() => {
    if (!wide || !frameReady) return;
    try { if (localStorage.getItem('lf-editor-tour')) return; } catch { return; }
    const t = setTimeout(() => setTour(true), 900);
    return () => clearTimeout(t);
  }, [wide, frameReady]);
  const endTour = () => { setTour(false); try { localStorage.setItem('lf-editor-tour', '1'); } catch {} };

  /* ---------- actions ---------- */
  const strip = (d: ThemeDoc) => JSON.stringify({ ...d, pages: {} });
  const unpublished = strip(doc) !== strip(published) || Object.keys(doc.pages).length > 0;

  const publish = async () => {
    setPublishing(true);
    try {
      if (!(await flush())) return;
      const r = await publishAction(latest.current);
      if (!r.ok) { toast.error(r.error); return; }
      if (r.data) { setPublished(r.data.doc); saved.current = r.data.doc; dispatch({ t: 'replace', doc: r.data.doc }); }
      toast.success('Loja publicada! As clientes já estão vendo as mudanças.');
      setJustPublished(true);
      setTimeout(() => setJustPublished(false), 2600);
      post({ type: 'refresh' });
    } finally { setPublishing(false); }
  };

  const discard = async () => {
    const ok = await confirm({ title: 'Descartar as alterações?', message: 'A loja volta a ficar igual à que está publicada agora. Isso não pode ser desfeito.', confirmLabel: 'Descartar', danger: true });
    if (!ok) return;
    if (timer.current) clearTimeout(timer.current);
    while (running.current) await running.current;
    const r = await discardDraftAction();
    if (!r.ok || !r.data) { if (!r.ok) toast.error(r.error); return; }
    saved.current = r.data.doc;
    dispatch({ t: 'reset', doc: r.data.doc });
    setStatus('saved');
    setViewState({ k: 'root' });
    toast.success('Pronto! A loja voltou a ficar como a publicada.');
    post({ type: 'refresh' });
  };

  const loadVersions = useCallback(async () => { const r = await listVersionsAction(); return r.ok ? r.data ?? [] : []; }, []);
  const restore = async (id: string) => {
    setVersions(false); // the confirm dialog sits below the drawer
    const ok = await confirm({ title: 'Voltar para esta versão?', message: 'Ela vai aparecer aqui no editor. A loja só muda quando você clicar em Publicar.', confirmLabel: 'Voltar para esta versão' });
    if (!ok) { setVersions(true); return; }
    while (running.current) await running.current;
    const r = await restoreVersionAction(id);
    if (!r.ok || !r.data) { if (!r.ok) toast.error(r.error); return; }
    const restored = r.data.doc;
    saved.current = restored;
    update(() => restored);
    setVersions(false);
    setViewState({ k: 'root' });
    toast.success('Versão carregada. Confira e clique em Publicar.');
    post({ type: 'refresh' });
  };

  const addSection = (t: SectionType) => {
    const list = adding ?? 'home';
    const s = makeSection(t);
    if (t === 'collection-grid') {
      s.blocks = data.collections.filter(c => c.depth === 0 && c.count > 0).slice(0, 4).map(c => ({ id: Math.random().toString(36).slice(2, 10), settings: { collectionId: c.id, image: null, label: '' } }));
    }
    if (t === 'instagram') s.settings.url = doc.global.social.instagram;
    // insert after the open part, or at the end
    const open = view.k === 'section' || view.k === 'block' ? findSection(doc, view.id) : null;
    update(d => { const l = [...listOf(d, list)]; l.splice(open?.key === list ? open.index + 1 : l.length, 0, s); return withList(d, list, l); });
    setAdding(null);
    go({ k: 'section', id: s.id }, { scroll: true }); // the preview scrolls to it as soon as it appears
  };

  const exit = async () => { await flush(); location.href = '/admin/editor/preview/?sair=1&path=/admin/'; };
  const openPreview = async () => { await flush(); window.open(`/admin/editor/preview/?path=${encodeURIComponent(pathOf(page))}`, '_blank', 'noopener'); };

  /* ---------- data for pickers ---------- */
  const editorData = useMemo<EditorData>(() => {
    const lib = new Set<string>();
    const sections = allSections(doc);
    for (const s of sections) for (const b of s.blocks) for (const k of ['image', 'mobileImage']) { const i = b.settings[k] as { url?: string } | null; if (i?.url) lib.add(i.url); }
    for (const s of sections) { const i = s.settings.image as { url?: string } | null; if (i?.url) lib.add(i.url); }
    data.collections.forEach(c => c.image && lib.add(c.image));
    data.products.slice(0, 40).forEach(p => p.image && lib.add(p.image));
    return {
      ...data,
      swatches: [
        { color: g.colors.primary, label: 'Cor principal' }, { color: g.colors.primaryDark, label: 'Cor escura' }, { color: g.colors.background, label: 'Fundo' },
        { color: g.colors.accentPink, label: 'Destaque' }, { color: g.announcement.bg, label: 'Barra de anúncio' },
      ],
      library: [...lib],
    };
  }, [data, doc, g.colors, g.announcement.bg]);

  const hover = useCallback((id: string | null) => { setHovered(id); post({ type: 'hover', id }); }, [post]);
  const ctx: PanelCtx = { doc, update, go, page, hovered, hover, onAdd: setAdding, show: id => post({ type: 'slide', id }) };

  const panel = (() => {
    switch (view.k) {
      case 'root': return <RootPanel {...ctx} />;
      case 'section': return <SectionPanel c={ctx} id={view.id} />;
      case 'block': return <BlockPanel c={ctx} id={view.id} blockId={view.blockId} />;
      case 'announcement': return <AnnouncementPanel c={ctx} />;
      case 'header': return <HeaderPanel c={ctx} />;
      case 'footer': return <FooterPanel c={ctx} />;
      case 'whatsapp': return <WhatsAppPanel c={ctx} />;
      case 'theme': return <ThemePanel c={ctx} />;
      case 'template': return <TemplatePanel c={ctx} t={view.t} />;
      case 'page': return <PagePanel c={ctx} id={view.id} />;
    }
  })();
  const viewKey = JSON.stringify(view);
  const panelTitle = view.k === 'root' ? 'Partes da página' : 'Editando';

  const panelBox = (
    <div className="relative h-full overflow-hidden">
      <AnimatePresence initial={false} custom={dir} mode="popLayout">
        <motion.div key={viewKey} custom={dir} className="absolute inset-0 overflow-y-auto overscroll-contain"
          initial={{ x: dir > 0 ? 60 : -60, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: dir > 0 ? -60 : 60, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 420, damping: 38, opacity: { duration: 0.15 } }}>
          {panel}
        </motion.div>
      </AnimatePresence>
    </div>
  );

  /* ---------- layout ---------- */
  return (
    <EditorDataProvider value={editorData}>
      <div className="flex h-dvh flex-col overflow-hidden bg-[#eee9ea] text-gray-900">
        {/* top bar */}
        <header className="relative z-30 flex h-16 shrink-0 items-center gap-1 border-b sm:gap-2 border-gray-200 bg-white px-2 sm:px-3">
          <button onClick={exit} className="flex h-11 items-center gap-1.5 rounded-xl px-3 text-[14px] font-semibold text-gray-700 hover:bg-gray-100" title="Voltar para o painel">
            <ArrowLeft className="h-5 w-5" /><span className="hidden xl:inline">Sair</span>
          </button>
          <div className="mx-1 hidden h-8 w-px bg-gray-200 lg:block" />
          <PageSelector value={page} onChange={changePage} compact={!wide} />

          {wide && (
            <div className="mx-auto hidden shrink-0 items-center gap-1 rounded-xl bg-gray-100 p-1 lg:flex" role="radiogroup" aria-label="Tamanho da tela">
              {([['desktop', Monitor, 'Computador'], ['mobile', Smartphone, 'Celular']] as const).map(([k, I, l]) => (
                <button key={k} role="radio" aria-checked={device === k} onClick={() => setDevice(k)}
                  className={cx('relative flex h-9 items-center gap-2 rounded-lg px-3 text-[13px] font-semibold transition-colors', device === k ? 'text-gray-900' : 'text-gray-500 hover:text-gray-800')}>
                  {device === k && <motion.span layoutId="dev" className="absolute inset-0 rounded-lg bg-white shadow-sm" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
                  <I className="relative h-4 w-4" /><span className="relative">{l}</span>
                </button>
              ))}
            </div>
          )}

          <div className={cx('flex shrink-0 items-center gap-1.5', !wide && 'ml-auto')}>
            <div className="flex items-center rounded-xl border border-gray-200 bg-white shadow-sm">
              <button onClick={() => dispatch({ t: 'undo' })} disabled={!h.past.length} title="Desfazer (Ctrl+Z)"
                className="flex h-10 items-center gap-1.5 rounded-l-xl px-2.5 text-[13px] font-semibold text-gray-700 hover:bg-gray-50 disabled:text-gray-300">
                <Undo2 className="h-[18px] w-[18px]" /><span className="hidden 2xl:inline">Desfazer</span>
              </button>
              <span className="h-6 w-px bg-gray-200" />
              <button onClick={() => dispatch({ t: 'redo' })} disabled={!h.future.length} title="Refazer" aria-label="Refazer"
                className="grid h-10 w-10 place-items-center rounded-r-xl text-gray-700 hover:bg-gray-50 disabled:text-gray-300"><Redo2 className="h-[18px] w-[18px]" /></button>
            </div>
            <SaveBadge status={status} onRetry={() => void flush()} />
            {wide && unpublished && (
              <button onClick={discard} className="hidden h-10 items-center rounded-xl px-3 text-[13px] font-semibold text-gray-600 hover:bg-gray-100 2xl:flex">Descartar alterações</button>
            )}
            <MoreActions wide={wide} onVersions={() => setVersions(true)} onPreview={openPreview} onDiscard={discard} canDiscard={unpublished} onTour={() => setTour(true)} />
            {wide && (
              <button onClick={openPreview} className="hidden h-10 items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 text-[13px] font-semibold text-gray-700 shadow-sm hover:bg-gray-50 xl:flex">
                <ExternalLink className="h-4 w-4" /> Visualizar
              </button>
            )}
            <button data-tour="publish" onClick={publish} disabled={publishing}
              className={cx('relative flex h-11 items-center gap-2 overflow-hidden rounded-xl px-3 text-[15px] font-bold text-white shadow-md transition active:scale-[.98] sm:px-5',
                justPublished ? 'bg-emerald-600' : 'bg-[#66253a] hover:bg-[#5a1f2d]')}>
              {publishing ? <LoaderCircle className="h-5 w-5 animate-spin" /> : justPublished ? <Check className="h-5 w-5" /> : <Rocket className="h-5 w-5" />}
              {justPublished ? 'Publicado!' : 'Publicar'}
              {unpublished && !publishing && !justPublished && <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-amber-300" title="Há mudanças que as clientes ainda não veem" />}
            </button>
          </div>
        </header>

        <div className="flex min-h-0 flex-1">
          {/* left panel (desktop) */}
          {wide && (
            <aside className="relative z-20 flex w-[360px] shrink-0 flex-col border-r border-gray-200 bg-white">
              <div className="border-b border-gray-100 px-4 py-3">
                <p className="text-[12px] font-bold uppercase tracking-wider text-gray-400">{panelTitle}</p>
                {view.k === 'root' && <p className="mt-0.5 flex items-center gap-1.5 text-[13px] text-gray-500"><MousePointerClick className="h-4 w-4" /> Toque numa parte para editar</p>}
              </div>
              <div className="min-h-0 flex-1">{panelBox}</div>
            </aside>
          )}

          {/* preview */}
          <main ref={stage} className="relative flex min-w-0 flex-1 justify-center overflow-hidden" data-tour="preview"
            style={{ backgroundImage: 'radial-gradient(#dcd3d5 1px, transparent 1px)', backgroundSize: '18px 18px' }}>
            <motion.div className={cx('relative h-full bg-white', device === 'mobile' && wide ? 'my-5 overflow-hidden rounded-[34px] border-[10px] border-gray-900 shadow-2xl' : '')}
              initial={false} animate={{ width: device === 'mobile' && wide ? 410 : '100%', height: device === 'mobile' && wide ? 'calc(100% - 40px)' : '100%' }}
              transition={{ type: 'spring', stiffness: 260, damping: 32 }}>
              <iframe ref={frame} src={startSrc} title="Pré-visualização da loja" className="block h-full w-full origin-top-left border-0 bg-white"
                style={scale < 1 ? { width: DESKTOP_W, height: stageSize.h / scale, transform: `scale(${scale})` } : undefined} />
              <AnimatePresence>
                {!frameReady && (
                  <motion.div exit={{ opacity: 0 }} className="absolute inset-0 grid place-items-center bg-white">
                    {frameError ? (
                      <div className="max-w-xs px-6 text-center">
                        <CloudAlert className="mx-auto h-8 w-8 text-[#7a2e3f]" />
                        <p className="mt-3 text-[15px] font-semibold text-gray-800">{frameError.text}</p>
                        <button type="button" onClick={() => (frameError.detail.startsWith('/admin/login') ? location.reload() : retryFrame())} className="mt-4 h-11 rounded-xl bg-[#5a1f2d] px-6 text-[14px] font-bold text-white">
                          {frameError.detail.startsWith('/admin/login') ? 'Entrar de novo' : 'Tentar de novo'}</button>
                        <p className="mt-3 text-[11px] text-gray-400">Detalhe: {frameError.detail}</p>
                      </div>
                    ) : (
                      <div className="text-center">
                        <LoaderCircle className="mx-auto h-8 w-8 animate-spin text-[#7a2e3f]" />
                        <p className="mt-3 text-[14px] font-semibold text-gray-600">Abrindo sua loja…</p>
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          </main>
        </div>

        {/* phone: bottom sheet with the panel */}
        {!wide && (
          <motion.div className="fixed inset-x-0 bottom-0 z-40 flex flex-col rounded-t-3xl border-t border-gray-200 bg-white shadow-[0_-12px_40px_rgba(0,0,0,.15)]"
            initial={false} animate={{ height: sheetOpen ? '72dvh' : 86 }} transition={{ type: 'spring', stiffness: 380, damping: 40 }}>
            <button onClick={() => setSheetOpen(o => !o)} className="flex shrink-0 flex-col items-center gap-1 pb-2 pt-2.5">
              <span className="h-1.5 w-12 rounded-full bg-gray-300" />
              <span className="flex items-center gap-1.5 text-[15px] font-bold text-gray-900">
                {sheetOpen ? 'Fechar' : view.k === 'root' ? 'Editar a página' : 'Continuar editando'}
                <ChevronUp className={cx('h-4 w-4 transition', sheetOpen && 'rotate-180')} />
              </span>
              {!sheetOpen && <span className="text-[12px] text-gray-500">ou toque numa parte da loja</span>}
            </button>
            <div className="min-h-0 flex-1">{sheetOpen && panelBox}</div>
          </motion.div>
        )}
      </div>

      <AddSectionModal open={adding != null} types={adding && adding !== 'home' ? AREAS[adding].types : HOME_TYPES} onClose={() => setAdding(null)} onPick={addSection} />
      <VersionsDrawer open={versions} onClose={() => setVersions(false)} load={loadVersions} onRestore={restore} />
      <Tour open={tour} onClose={endTour} />
    </EditorDataProvider>
  );
}

function SaveBadge({ status, onRetry }: { status: 'saved' | 'saving' | 'dirty' | 'error'; onRetry: () => void }) {
  if (status === 'error') {
    return <button onClick={onRetry} className="flex h-10 items-center gap-1.5 rounded-xl bg-red-50 px-3 text-[13px] font-semibold text-red-700"><CloudAlert className="h-4 w-4" /> Não salvou · tentar de novo</button>;
  }
  const saving = status !== 'saved';
  return (
    <span className="hidden h-10 items-center gap-1.5 px-2 text-[13px] font-semibold text-gray-500 md:flex" aria-live="polite">
      <AnimatePresence mode="wait" initial={false}>
        <motion.span key={saving ? 's' : 'ok'} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} className="flex items-center gap-1.5">
          {saving ? <><LoaderCircle className="h-4 w-4 animate-spin" /> Salvando…</> : <><Check className="h-4 w-4 text-emerald-600" /> Salvo</>}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

function MoreActions({ wide, onVersions, onPreview, onDiscard, canDiscard, onTour }: { wide: boolean; onVersions: () => void; onPreview: () => void; onDiscard: () => void; canDiscard: boolean; onTour: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLButtonElement>(null);
  const items = [
    { label: 'Versões publicadas', icon: History, run: onVersions },
    ...(!wide ? [{ label: 'Visualizar em nova aba', icon: ExternalLink, run: onPreview }] : []),
    ...(canDiscard ? [{ label: 'Descartar alterações', icon: RotateCcw, run: onDiscard, danger: true }] : []),
    ...(wide ? [{ label: 'Ver o passo a passo', icon: MousePointerClick, run: onTour }] : []),
  ];
  return (
    <>
      <button ref={ref} onClick={() => setOpen(o => !o)} title="Versões e mais opções" aria-label="Versões e mais opções"
        className="flex h-10 items-center gap-1.5 rounded-xl px-2.5 text-[13px] font-semibold text-gray-700 hover:bg-gray-100">
        {wide ? <><History className="h-[18px] w-[18px]" /><span className="hidden 2xl:inline">Versões</span></> : <Ellipsis className="h-5 w-5" />}
      </button>
      <Popover anchor={ref} open={open} onClose={() => setOpen(false)} width={250}>
        <div className="p-1.5">
          {items.map(i => (
            <button key={i.label} onClick={() => { setOpen(false); i.run(); }}
              className={cx('flex h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-[14px] font-semibold', 'danger' in i && i.danger ? 'text-red-600 hover:bg-red-50' : 'text-gray-700 hover:bg-gray-50')}>
              <i.icon className="h-[18px] w-[18px]" />{i.label}
            </button>
          ))}
        </div>
      </Popover>
    </>
  );
}
