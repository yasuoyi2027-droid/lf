'use client';
// Shopify-style contextual save bar: covers the top bar while a form has unsaved changes.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { CircleAlert, LoaderCircle } from 'lucide-react';

export function SaveBar({ dirty, saving, onSave, onDiscard, message = 'Alterações não salvas', saveLabel = 'Salvar' }: {
  dirty: boolean; saving?: boolean; onSave: () => void; onDiscard?: () => void; message?: string; saveLabel?: string;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  // warn before leaving the page with unsaved changes
  useEffect(() => {
    if (!dirty) return;
    const fn = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener('beforeunload', fn);
    return () => window.removeEventListener('beforeunload', fn);
  }, [dirty]);
  // Ctrl/Cmd+S saves
  useEffect(() => {
    if (!dirty) return;
    const fn = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') { e.preventDefault(); if (!saving) onSave(); } };
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
  }, [dirty, saving, onSave]);

  if (!mounted) return null;
  return createPortal(
    <AnimatePresence>
      {dirty && (
        <motion.div role="region" aria-label="Alterações não salvas"
          initial={{ y: -64, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -64, opacity: 0 }} transition={{ type: 'spring', stiffness: 460, damping: 38 }}
          className="fixed inset-x-0 top-0 z-[70] flex h-14 items-center gap-3 bg-[#1a1a1a] px-4 text-white shadow-lg sm:px-6">
          <CircleAlert className="h-4 w-4 shrink-0 text-amber-300" />
          <p className="min-w-0 flex-1 truncate text-[13px] font-medium">{message}</p>
          {onDiscard && (
            <button type="button" onClick={onDiscard} disabled={saving} className="h-8 rounded-lg bg-white/10 px-3 text-[13px] font-medium text-white transition hover:bg-white/20 disabled:opacity-50">Descartar</button>
          )}
          <button type="button" onClick={onSave} disabled={saving} className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white px-3.5 text-[13px] font-semibold text-gray-900 shadow-sm transition hover:bg-gray-100 disabled:opacity-70">
            {saving && <LoaderCircle className="h-3.5 w-3.5 animate-spin" />}{saveLabel}
          </button>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
