'use client';
// Tiny bridge between the store (in the theme editor's iframe) and the editor. Only rendered in preview mode
// (preview cookie + admin session). It outlines sections on hover, reports clicks, scrolls to the selected section and
// refreshes the page when the draft changes. Outside the iframe ("Visualizar") it only shows a small preview badge.
import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useCart } from '@/lib/cart/store';

const ACCENT = '#2563eb';
type Msg = { lf?: string; type?: string; [k: string]: unknown };

function makeBox(solid: boolean) {
  const box = document.createElement('div');
  box.setAttribute('aria-hidden', 'true');
  Object.assign(box.style, {
    position: 'fixed', pointerEvents: 'none', zIndex: '2147483000', display: 'none', borderRadius: '6px',
    outline: `2px ${solid ? 'solid' : 'dashed'} ${ACCENT}`, outlineOffset: '-2px',
    boxShadow: solid ? 'inset 0 0 0 9999px rgba(37,99,235,.04)' : 'none', transition: 'top .12s ease, left .12s ease, width .12s ease, height .12s ease, opacity .15s',
  });
  const tag = document.createElement('span');
  Object.assign(tag.style, {
    position: 'absolute', left: '6px', top: '6px', background: ACCENT, color: '#fff', font: '600 11px/1 system-ui, sans-serif',
    padding: '5px 8px', borderRadius: '6px', whiteSpace: 'nowrap', boxShadow: '0 2px 8px rgba(0,0,0,.18)', opacity: solid ? '1' : '.9',
  });
  box.appendChild(tag);
  document.body.appendChild(box);
  return { box, tag };
}

const find = (id: string | null) => (id ? document.querySelector<HTMLElement>(`[data-section-id="${CSS.escape(id)}"]`) : null);

function place(o: { box: HTMLDivElement; tag: HTMLSpanElement }, el: HTMLElement | null) {
  if (!el || !el.isConnected) { o.box.style.display = 'none'; return; }
  const r = el.getBoundingClientRect();
  if (r.height < 2) { o.box.style.display = 'none'; return; }
  const top = Math.max(r.top, 0), bottom = Math.min(r.bottom, innerHeight);
  Object.assign(o.box.style, { display: bottom > top ? 'block' : 'none', top: `${top}px`, left: `${Math.max(r.left, 0)}px`, width: `${Math.min(r.width, innerWidth)}px`, height: `${bottom - top}px` });
  o.tag.textContent = el.dataset.sectionLabel || 'Seção';
}

export function EditorBridge() {
  const router = useRouter();
  const pathname = usePathname();
  const { setOpen } = useCart();
  const [inFrame, setInFrame] = useState<boolean | null>(null);
  const state = useRef({ hover: null as string | null, selected: null as string | null });

  useEffect(() => { setInFrame(window.parent !== window); }, []);

  // tell the editor which page is showing (initial load, every navigation, and whenever the editor asks: when this
  // page opens before the editor is listening, the first message is lost)
  useEffect(() => {
    if (!inFrame) return;
    const ready = () => {
      const sections = [...document.querySelectorAll<HTMLElement>('[data-section-id]')].map(e => e.dataset.sectionId);
      window.parent.postMessage({ lf: 'preview', type: 'ready', path: location.pathname + location.search, sections }, location.origin);
    };
    const onHello = (e: MessageEvent<Msg>) => { if (e.origin === location.origin && e.data?.lf === 'editor' && e.data.type === 'hello') ready(); };
    addEventListener('message', onHello);
    ready();
    return () => removeEventListener('message', onHello);
  }, [inFrame, pathname]);

  useEffect(() => {
    if (!inFrame) return;
    const hoverBox = makeBox(false), selBox = makeBox(true);
    const post = (m: Msg) => window.parent.postMessage({ lf: 'preview', ...m }, location.origin);
    let raf = 0;
    const draw = () => {
      raf = 0;
      const { hover, selected } = state.current;
      place(selBox, find(selected));
      place(hoverBox, hover && hover !== selected ? find(hover) : null);
    };
    const schedule = () => { if (!raf) raf = requestAnimationFrame(draw); };

    const onMove = (e: MouseEvent) => {
      const el = (e.target as Element | null)?.closest<HTMLElement>('[data-section-id]');
      const id = el?.dataset.sectionId ?? null;
      if (id !== state.current.hover) { state.current.hover = id; schedule(); post({ type: 'hover', id }); }
    };
    const onLeave = () => { state.current.hover = null; schedule(); };
    const onClick = (e: MouseEvent) => {
      const t = e.target as Element | null;
      const el = t?.closest<HTMLElement>('[data-section-id]');
      if (el) { state.current.selected = el.dataset.sectionId ?? null; schedule(); post({ type: 'select', id: state.current.selected }); }
      // links don't navigate inside the editor (use the page selector on top); buttons keep working
      if (t?.closest('a[href]')) { e.preventDefault(); e.stopPropagation(); }
    };
    let pending: string | null = null;
    let settle = 0, scrollGen = 0;
    // The store header is sticky and gets shorter once the page scrolls (more on phones), so its height before the
    // scroll is not the one that covers the part afterwards: aim with the current height, then correct once settled.
    const headerBottom = () => {
      const h = document.querySelector<HTMLElement>('.hdr');
      if (!h) return 0;
      const pos = getComputedStyle(h).position;
      return pos === 'sticky' || pos === 'fixed' ? Math.max(0, h.getBoundingClientRect().bottom) : 0;
    };
    const scrollTo_ = (id: string) => {
      const el = find(id);
      if (!el) return false;
      const gen = ++scrollGen;
      if (id === 'header' || id === 'announcement') { window.scrollTo({ top: 0, behavior: 'smooth' }); return true; }
      const target = () => Math.max(0, el.getBoundingClientRect().top + scrollY - headerBottom());
      window.scrollTo({ top: target(), behavior: 'smooth' });
      const align = () => {
        if (gen !== scrollGen || !el.isConnected) return;
        const covered = headerBottom() - el.getBoundingClientRect().top;
        if (Math.abs(covered) > 1) window.scrollTo({ top: target(), behavior: 'instant' });
      };
      const fix = () => {
        removeEventListener('scrollend', fix); clearTimeout(settle);
        align();
        settle = window.setTimeout(align, 350); // the header's shrink animation (.25s) may still be running
      };
      clearTimeout(settle);
      addEventListener('scrollend', fix);
      settle = window.setTimeout(fix, 900); // browsers without scrollend, or nothing to scroll
      return true;
    };
    const onMsg = (e: MessageEvent<Msg>) => {
      if (e.origin !== location.origin || e.data?.lf !== 'editor') return;
      const d = e.data;
      if (d.type === 'select' || d.type === 'hover') {
        const id = (d.id as string | null) ?? null;
        if (d.type === 'select') state.current.selected = id; else state.current.hover = id;
        if (d.type === 'select') pending = d.scroll && id && !scrollTo_(id) ? id : null; // a part just added appears after the refresh
        schedule();
      } else if (d.type === 'slide') {
        dispatchEvent(new CustomEvent('lf:slide', { detail: (d.id as string | null) ?? null }));
      } else if (d.type === 'announcement') {
        dispatchEvent(new CustomEvent('lf:ann', { detail: d.value }));
      } else if (d.type === 'refresh') {
        router.refresh();
      } else if (d.type === 'vars') {
        const root = document.querySelector<HTMLElement>('.lf');
        for (const [k, v] of Object.entries(d.vars as Record<string, string>)) root?.style.setProperty(k, v);
      } else if (d.type === 'text') {
        document.querySelectorAll<HTMLElement>(`[data-live="${CSS.escape(String(d.key))}"]`).forEach(n => { n.textContent = String(d.value ?? ''); });
      } else if (d.type === 'navigate') {
        const path = String(d.path || '/');
        if (/^\/(?!\/)/.test(path)) { window.scrollTo(0, 0); router.push(path); }
      } else if (d.type === 'cart') {
        setOpen(!!d.open);
      }
    };
    // keep the outlines glued to the sections while scrolling, resizing and after refreshes
    const mo = new MutationObserver(() => { if (pending && scrollTo_(pending)) pending = null; schedule(); });
    mo.observe(document.body, { childList: true, subtree: true });
    addEventListener('scroll', schedule, { passive: true });
    addEventListener('resize', schedule);
    addEventListener('mousemove', onMove, { passive: true });
    document.documentElement.addEventListener('mouseleave', onLeave);
    addEventListener('click', onClick, true);
    addEventListener('message', onMsg);
    const tick = setInterval(schedule, 400); // carousels/animations move things without DOM mutations
    post({ type: 'bridge' });
    return () => {
      mo.disconnect(); clearInterval(tick); clearTimeout(settle);
      removeEventListener('scroll', schedule); removeEventListener('resize', schedule); removeEventListener('mousemove', onMove);
      document.documentElement.removeEventListener('mouseleave', onLeave);
      removeEventListener('click', onClick, true); removeEventListener('message', onMsg);
      hoverBox.box.remove(); selBox.box.remove();
      if (raf) cancelAnimationFrame(raf);
    };
  }, [inFrame, router, setOpen]);

  // inside the editor the cookie notice would only cover the store being edited
  if (inFrame) return <style>{'.lf .cookie{display:none!important}'}</style>;
  if (inFrame !== false) return null;
  // opened with "Visualizar": a small badge so the admin knows this is the draft
  return (
    <div style={{ position: 'fixed', left: '50%', bottom: 18, transform: 'translateX(-50%)', zIndex: 2147483000, display: 'flex', alignItems: 'center', gap: 10,
      background: 'rgba(17,24,39,.92)', color: '#fff', borderRadius: 999, padding: '8px 8px 8px 16px', font: '500 13px/1.2 system-ui, sans-serif', boxShadow: '0 10px 30px rgba(0,0,0,.25)', backdropFilter: 'blur(6px)' }}>
      <span style={{ width: 8, height: 8, borderRadius: 9, background: '#f59e0b' }} />
      Pré-visualização do rascunho
      <a href={`/admin/editor/preview/?sair=1&path=${encodeURIComponent(pathname)}`} style={{ background: '#fff', color: '#111827', borderRadius: 999, padding: '6px 12px', fontWeight: 600 }}>Ver loja publicada</a>
    </div>
  );
}
