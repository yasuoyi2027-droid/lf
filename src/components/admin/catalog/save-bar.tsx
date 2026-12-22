'use client';
// Shopify-like contextual save bar + "you have unsaved changes" guard.
import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import { CircleAlert } from 'lucide-react';
import { Spinner } from '../ui/controls';
import { useConfirm } from '../ui/feedback';

/** Warns before leaving the page (tab close/reload and in-app links) while `dirty`. */
export function useUnsavedGuard(dirty: boolean) {
  const confirm = useConfirm();
  const router = useRouter();
  const dirtyRef = useRef(dirty);
  useEffect(() => { dirtyRef.current = dirty; }, [dirty]);
  useEffect(() => {
    const onBefore = (e: BeforeUnloadEvent) => { if (dirtyRef.current) e.preventDefault(); };
    const onClick = async (e: MouseEvent) => {
      if (!dirtyRef.current || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || a.target === '_blank' || a.hasAttribute('download') || a.dataset.noGuard !== undefined) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || (url.pathname === location.pathname && url.search === location.search)) return;
      e.preventDefault();
      e.stopPropagation();
      const ok = await confirm({
        title: 'Sair sem salvar?', message: 'Você tem alterações que ainda não foram salvas. Se sair agora, elas serão perdidas.',
        confirmLabel: 'Sair sem salvar', cancelLabel: 'Continuar editando', danger: true,
      });
      if (ok) { dirtyRef.current = false; router.push(url.pathname + url.search + url.hash); }
    };
    window.addEventListener('beforeunload', onBefore);
    document.addEventListener('click', onClick, true);
    return () => { window.removeEventListener('beforeunload', onBefore); document.removeEventListener('click', onClick, true); };
  }, [confirm, router]);
}

/** Dark bar over the admin top bar while there are unsaved changes. */
export function SaveBar({ show, saving, onSave, onDiscard, message = 'Alterações não salvas', saveLabel = 'Salvar', discardLabel = 'Descartar' }: {
  show: boolean; saving: boolean; onSave: () => void; onDiscard: () => void; message?: string; saveLabel?: string; discardLabel?: string;
}) {
  useEffect(() => {
    if (!show) return;
    const onKey = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') { e.preventDefault(); if (!saving) onSave(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [show, saving, onSave]);
  return (
    <AnimatePresence>
      {show && (
        <motion.div initial={{ y: -64, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -64, opacity: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 36 }}
          className="fixed inset-x-0 top-0 z-[45] print:hidden" role="region" aria-label="Alterações não salvas">
          <div className="flex h-14 items-center gap-3 bg-[#2a1f22] px-4 text-white shadow-lg shadow-black/10 sm:px-6">
            <CircleAlert className="hidden h-4 w-4 shrink-0 text-amber-300 sm:block" />
            <p className="min-w-0 flex-1 truncate text-sm font-medium">{message}</p>
            <button type="button" onClick={onDiscard} disabled={saving}
              className="h-9 shrink-0 rounded-lg px-3.5 text-sm font-medium text-white/90 ring-1 ring-white/20 transition hover:bg-white/10 disabled:opacity-50">{discardLabel}</button>
            <button type="button" onClick={onSave} disabled={saving}
              className="flex h-9 shrink-0 items-center gap-2 rounded-lg bg-white px-4 text-sm font-semibold text-gray-900 shadow-sm transition hover:bg-gray-100 active:scale-[.98] disabled:opacity-70">
              {saving && <Spinner />} {saveLabel}
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
