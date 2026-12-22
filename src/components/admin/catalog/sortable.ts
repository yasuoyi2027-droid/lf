'use client';
// Pointer-based drag-to-reorder for grids and lists (mouse, touch via a handle, keyboard arrows).
// Items animate into place with motion `layout`; the dragged item follows the pointer.
import { useLayoutEffect, useRef, useState } from 'react';
import { animate, useMotionValue } from 'motion/react';

type Drag = {
  key: string; pointerId: number; startX: number; startY: number; startLeft: number; startTop: number;
  clientX: number; clientY: number; active: boolean; raf: number;
};

const move = <T,>(arr: T[], from: number, to: number) => { const a = [...arr]; const [it] = a.splice(from, 1); a.splice(to, 0, it); return a; };
const INTERACTIVE = 'button, a, input, textarea, select, label, [data-no-drag]';

export function useSortable(keys: string[], onReorder: (keys: string[]) => void, { disabled = false }: { disabled?: boolean } = {}) {
  const container = useRef<HTMLElement | null>(null);
  const els = useRef(new Map<string, HTMLElement>());
  const st = useRef<Drag | null>(null);
  const liveRef = useRef<string[] | null>(null);
  const [live, setLive] = useState<string[] | null>(null);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const keysRef = useRef(keys);
  const reorderRef = useRef(onReorder);
  useLayoutEffect(() => { keysRef.current = keys; reorderRef.current = onReorder; });

  const follow = () => {
    const d = st.current;
    const el = d && els.current.get(d.key);
    if (!d || !el) return;
    x.set(d.clientX + window.scrollX - d.startX - (el.offsetLeft - d.startLeft));
    y.set(d.clientY + window.scrollY - d.startY - (el.offsetTop - d.startTop));
  };
  // after the order changes, the dragged item has a new slot: keep it under the pointer
  useLayoutEffect(() => { if (st.current?.active) follow(); });

  const hitTest = () => {
    const d = st.current, box = container.current, order = liveRef.current;
    if (!d || !box || !order) return;
    const r = box.getBoundingClientRect();
    const px = d.clientX - r.left, py = d.clientY - r.top;
    for (const k of order) {
      if (k === d.key) continue;
      const el = els.current.get(k);
      if (!el) continue;
      if (px >= el.offsetLeft && px <= el.offsetLeft + el.offsetWidth && py >= el.offsetTop && py <= el.offsetTop + el.offsetHeight) {
        const next = move(order, order.indexOf(d.key), order.indexOf(k));
        liveRef.current = next;
        setLive(next);
        return;
      }
    }
  };

  const onMove = (e: PointerEvent) => {
    const d = st.current;
    if (!d || e.pointerId !== d.pointerId) return;
    d.clientX = e.clientX; d.clientY = e.clientY;
    if (!d.active) {
      if (Math.hypot(e.clientX + window.scrollX - d.startX, e.clientY + window.scrollY - d.startY) < 6) return;
      d.active = true;
      liveRef.current = [...keysRef.current];
      setLive(liveRef.current);
      setActiveKey(d.key);
      document.body.style.userSelect = 'none';
      const loop = () => {
        const s = st.current;
        if (!s?.active) return;
        const edge = 72, h = window.innerHeight;
        const speed = s.clientY < edge ? -Math.ceil((edge - s.clientY) / 5) : s.clientY > h - edge ? Math.ceil((s.clientY - (h - edge)) / 5) : 0;
        if (speed) { window.scrollBy(0, speed); follow(); hitTest(); }
        s.raf = requestAnimationFrame(loop);
      };
      d.raf = requestAnimationFrame(loop);
    }
    e.preventDefault();
    follow();
    hitTest();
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
    // swallow the click that follows a drag
    const stop = (ev: MouseEvent) => { ev.stopPropagation(); ev.preventDefault(); };
    window.addEventListener('click', stop, { capture: true, once: true });
    setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 50);
    const order = liveRef.current;
    liveRef.current = null;
    setLive(null);
    if (order && order.join('|') !== keysRef.current.join('|')) reorderRef.current(order);
    const spring = { type: 'spring' as const, stiffness: 500, damping: 38 };
    Promise.all([animate(x, 0, spring), animate(y, 0, spring)]).then(() => setActiveKey(k => (k === d.key ? null : k)));
  };

  const bind = (key: string) => ({
    ref: (el: HTMLElement | null) => { if (el) els.current.set(key, el); else els.current.delete(key); },
    onPointerDown: (e: React.PointerEvent) => {
      if (disabled || e.button !== 0 || st.current) return;
      const t = e.target as Element;
      const handle = t.closest('[data-drag-handle]');
      if (!handle && t.closest(INTERACTIVE)) return;
      if (e.pointerType !== 'mouse' && !handle) return; // touch: only from the handle, so the page still scrolls
      const el = els.current.get(key);
      if (!el) return;
      if (activeKey) { x.set(0); y.set(0); setActiveKey(null); }
      st.current = { key, pointerId: e.pointerId, startX: e.pageX, startY: e.pageY, startLeft: el.offsetLeft, startTop: el.offsetTop, clientX: e.clientX, clientY: e.clientY, active: false, raf: 0 };
      window.addEventListener('pointermove', onMove, { passive: false });
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    },
  });

  /** Arrow keys on a focused handle move the item. */
  const onHandleKey = (key: string) => (e: React.KeyboardEvent) => {
    if (disabled) return;
    const i = keysRef.current.indexOf(key);
    const d = e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : 0;
    if (!d || i < 0) return;
    e.preventDefault();
    const j = i + d;
    if (j < 0 || j >= keysRef.current.length) return;
    reorderRef.current(move(keysRef.current, i, j));
  };

  return {
    order: live ?? keys,
    dragging: !!live,
    activeKey,
    x, y,
    containerRef: (el: HTMLElement | null) => { container.current = el; },
    bind,
    onHandleKey,
  };
}
