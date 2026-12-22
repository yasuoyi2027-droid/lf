'use client';
// Anchored popover rendered in a portal (never clipped by overflow containers). Bottom sheet on phones when asked.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ChevronRight } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { cx } from './basic';

type Align = 'start' | 'end' | 'center';

// Open popovers, innermost last: only the top one reacts to Escape.
const stack: symbol[] = [];

function useIsPhone() {
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 639px)');
    const on = () => setPhone(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return phone;
}

export function Popover({
  open, onClose, anchorRef, children, align = 'start', matchWidth = false, sheetOnMobile = false, className, title, offset = 6,
}: {
  open: boolean; onClose: () => void; anchorRef: React.RefObject<HTMLElement | null>; children: React.ReactNode;
  align?: Align; matchWidth?: boolean; sheetOnMobile?: boolean; className?: string; title?: React.ReactNode; offset?: number;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const phone = useIsPhone();
  const sheet = sheetOnMobile && phone;
  const [pos, setPos] = useState<{ top: number; left: number; minWidth?: number; up: boolean } | null>(null);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const place = useCallback(() => {
    const a = anchorRef.current;
    const p = panel.current;
    if (!a) return;
    const r = a.getBoundingClientRect();
    const pw = p?.offsetWidth ?? 240;
    const ph = p?.offsetHeight ?? 200;
    const vw = window.innerWidth, vh = window.innerHeight;
    let left = align === 'end' ? r.right - pw : align === 'center' ? r.left + r.width / 2 - pw / 2 : r.left;
    left = Math.max(8, Math.min(left, vw - pw - 8));
    const below = vh - r.bottom;
    const up = below < ph + offset + 8 && r.top > below;
    const top = up ? Math.max(8, r.top - ph - offset) : r.bottom + offset;
    setPos({ top, left, minWidth: matchWidth ? r.width : undefined, up });
  }, [anchorRef, align, matchWidth, offset]);

  useLayoutEffect(() => {
    if (!open || sheet) return;
    place();
    const id = requestAnimationFrame(place); // second pass once the panel has its real size
    return () => cancelAnimationFrame(id);
  }, [open, sheet, place]);

  useEffect(() => {
    if (!open) return;
    const me = Symbol('popover');
    stack.push(me);
    const onDown = (e: MouseEvent | TouchEvent) => {
      const t = e.target as Node;
      if (panel.current?.contains(t) || anchorRef.current?.contains(t)) return;
      // clicks inside a nested popover (opened from this one) don't close it
      if (t instanceof Element && t.closest('[data-admin-popover]') && stack[stack.length - 1] !== me) return;
      onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || stack[stack.length - 1] !== me) return;
      e.stopPropagation(); onClose(); anchorRef.current?.focus?.();
    };
    const onMove = () => { if (!sheet) place(); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown, { passive: true });
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', onMove);
    window.addEventListener('scroll', onMove, true);
    return () => {
      const i = stack.indexOf(me); if (i >= 0) stack.splice(i, 1);
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', onMove);
      window.removeEventListener('scroll', onMove, true);
    };
  }, [open, onClose, anchorRef, place, sheet]);

  useEffect(() => {
    if (!open || !sheet) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [open, sheet]);

  if (!mounted) return null;
  return createPortal(
    <AnimatePresence>
      {open && (sheet ? (
        <motion.div key="sheet" className="fixed inset-0 z-[120] flex items-end" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-gray-900/40" onClick={onClose} />
          <motion.div ref={panel} data-admin-popover="" role="dialog" aria-modal="true" initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', stiffness: 420, damping: 40 }}
            className="relative max-h-[88dvh] w-full overflow-y-auto rounded-t-2xl bg-white pb-[env(safe-area-inset-bottom)] shadow-2xl">
            <div className="sticky top-0 z-10 flex justify-center bg-white pb-1 pt-2"><span className="h-1 w-10 rounded-full bg-gray-300" /></div>
            {title && <p className="px-4 pb-1 text-sm font-semibold text-gray-900">{title}</p>}
            {children}
          </motion.div>
        </motion.div>
      ) : (
        <motion.div
          key="pop" ref={panel} data-admin-popover="" role="dialog"
          initial={{ opacity: 0, y: pos?.up ? 4 : -4, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.1 } }}
          transition={{ duration: 0.14, ease: 'easeOut' }}
          style={{ position: 'fixed', top: pos?.top ?? -9999, left: pos?.left ?? -9999, minWidth: pos?.minWidth, visibility: pos ? 'visible' : 'hidden' }}
          className={cx('z-[120] max-w-[calc(100vw-16px)] rounded-xl border border-gray-200 bg-white shadow-[0_12px_32px_-8px_rgba(16,24,40,.22),0_2px_6px_rgba(16,24,40,.06)]', className)}
        >
          {children}
        </motion.div>
      ))}
    </AnimatePresence>,
    document.body,
  );
}

/* ---------------- dropdown menu (actions list) ---------------- */

export type MenuItem = { label: React.ReactNode; icon?: LucideIcon; onSelect?: () => void; href?: string; danger?: boolean; disabled?: boolean; hint?: React.ReactNode; checked?: boolean; external?: boolean } | 'divider' | { heading: string };

export function DropdownMenu({ trigger, items, align = 'end', className, menuClassName }: {
  trigger: (p: { open: boolean; toggle: () => void; ref: React.RefObject<HTMLButtonElement | null> }) => React.ReactNode;
  items: MenuItem[]; align?: Align; className?: string; menuClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
  return (
    <span className={cx('inline-flex', className)}>
      {trigger({ open, toggle: () => setOpen(o => !o), ref })}
      <Popover open={open} onClose={close} anchorRef={ref} align={align} className={cx('min-w-48 p-1.5', menuClassName)}>
        <div role="menu">
          {items.map((it, i) => {
            if (it === 'divider') return <div key={i} className="my-1 h-px bg-gray-100" />;
            if ('heading' in it) return <p key={i} className="px-2.5 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-gray-400">{it.heading}</p>;
            const Icon = it.icon;
            const cls = cx('flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] transition-colors disabled:pointer-events-none disabled:opacity-40',
              it.danger ? 'text-red-600 hover:bg-red-50' : 'text-gray-700 hover:bg-gray-100 hover:text-gray-900');
            const inner = (
              <>
                {Icon && <Icon className="h-4 w-4 shrink-0 opacity-80" />}
                <span className="flex-1">{it.label}</span>
                {it.hint && <span className="text-xs text-gray-400">{it.hint}</span>}
                {it.checked && <Check className="h-4 w-4 text-[#66253a]" />}
                {it.href && it.external && <ChevronRight className="h-3.5 w-3.5 text-gray-300" />}
              </>
            );
            return it.href ? (
              <a key={i} role="menuitem" href={it.href} target={it.external ? '_blank' : undefined} rel={it.external ? 'noreferrer' : undefined} className={cls} onClick={close}>{inner}</a>
            ) : (
              <button key={i} type="button" role="menuitem" disabled={it.disabled} className={cls} onClick={() => { close(); it.onSelect?.(); }}>{inner}</button>
            );
          })}
        </div>
      </Popover>
    </span>
  );
}
