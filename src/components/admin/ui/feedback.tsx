'use client';
// Toasts, modal and confirmation dialog for the admin.
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CircleAlert, CircleCheck, Info, X } from 'lucide-react';
import { btn, cx } from './basic';

/* ---------------- toasts ---------------- */

type ToastKind = 'success' | 'error' | 'info';
type ToastItem = { id: number; kind: ToastKind; message: string };
type ToastApi = { success: (m: string) => void; error: (m: string) => void; info: (m: string) => void };

const ToastCtx = createContext<ToastApi | null>(null);
const ConfirmCtx = createContext<((o: ConfirmOptions) => Promise<boolean>) | null>(null);

export function useToast(): ToastApi {
  const ctx = useContext(ToastCtx);
  if (!ctx) throw new Error('useToast outside AdminProviders');
  return ctx;
}

type ConfirmOptions = { title: string; message?: React.ReactNode; confirmLabel?: string; cancelLabel?: string; danger?: boolean };
export function useConfirm() {
  const ctx = useContext(ConfirmCtx);
  if (!ctx) throw new Error('useConfirm outside AdminProviders');
  return ctx;
}

export function AdminProviders({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const seq = useRef(0);
  const push = useCallback((kind: ToastKind, message: string) => {
    const id = ++seq.current;
    setToasts(t => [...t.slice(-3), { id, kind, message }]);
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), kind === 'error' ? 6000 : 3500);
  }, []);
  const api = useRef<ToastApi>({ success: m => push('success', m), error: m => push('error', m), info: m => push('info', m) });

  const [confirmState, setConfirmState] = useState<(ConfirmOptions & { resolve: (v: boolean) => void }) | null>(null);
  const confirm = useCallback((o: ConfirmOptions) => new Promise<boolean>(resolve => setConfirmState({ ...o, resolve })), []);
  const close = (v: boolean) => { confirmState?.resolve(v); setConfirmState(null); };

  return (
    <ToastCtx.Provider value={api.current}>
      <ConfirmCtx.Provider value={confirm}>
        {children}
        <div className="pointer-events-none fixed inset-x-0 bottom-20 z-[100] flex flex-col items-center gap-2 px-4 sm:inset-x-auto sm:right-5 sm:items-end" aria-live="polite">
          <AnimatePresence initial={false}>
            {toasts.map(t => (
              <motion.div
                key={t.id}
                layout
                initial={{ opacity: 0, y: 16, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.96, transition: { duration: 0.15 } }}
                transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                className={cx(
                  'pointer-events-auto flex w-full max-w-sm items-start gap-2.5 rounded-xl px-4 py-3 text-sm shadow-lg ring-1',
                  t.kind === 'error' ? 'bg-white text-red-800 ring-red-200' : 'bg-gray-900 text-white ring-black/5',
                )}
                role={t.kind === 'error' ? 'alert' : 'status'}
              >
                {t.kind === 'success' && <CircleCheck className="mt-px h-4 w-4 shrink-0 text-emerald-400" />}
                {t.kind === 'error' && <CircleAlert className="mt-px h-4 w-4 shrink-0 text-red-500" />}
                {t.kind === 'info' && <Info className="mt-px h-4 w-4 shrink-0 text-sky-300" />}
                <span className="flex-1">{t.message}</span>
                <button onClick={() => setToasts(x => x.filter(y => y.id !== t.id))} className="opacity-60 hover:opacity-100" aria-label="Fechar">
                  <X className="h-4 w-4" />
                </button>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
        <Modal open={!!confirmState} onClose={() => close(false)} title={confirmState?.title ?? ''} size="sm"
          footer={
            <>
              <button className={btn('secondary')} onClick={() => close(false)}>{confirmState?.cancelLabel ?? 'Cancelar'}</button>
              <button autoFocus className={btn(confirmState?.danger ? 'danger' : 'primary')} onClick={() => close(true)}>{confirmState?.confirmLabel ?? 'Confirmar'}</button>
            </>
          }>
          {confirmState?.message && <div className="text-sm text-gray-600">{confirmState.message}</div>}
        </Modal>
      </ConfirmCtx.Provider>
    </ToastCtx.Provider>
  );
}

/* ---------------- modal ---------------- */

export function Modal({ open, onClose, title, description, children, footer, size = 'md' }: {
  open: boolean; onClose: () => void; title: React.ReactNode; description?: React.ReactNode; children?: React.ReactNode; footer?: React.ReactNode; size?: 'sm' | 'md' | 'lg' | 'xl';
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[90] flex items-end justify-center sm:items-center sm:p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <motion.div className="absolute inset-0 bg-gray-900/40 backdrop-blur-[2px]" onClick={onClose} />
          <motion.div
            role="dialog" aria-modal="true"
            initial={{ opacity: 0, y: 40, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 24, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 380, damping: 34 }}
            className={cx(
              'relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl',
              size === 'sm' && 'sm:max-w-md', size === 'md' && 'sm:max-w-lg', size === 'lg' && 'sm:max-w-2xl', size === 'xl' && 'sm:max-w-4xl',
            )}
          >
            <div className="flex items-start justify-between gap-4 border-b border-gray-100 px-5 py-4">
              <div>
                <h2 className="text-base font-semibold text-gray-900">{title}</h2>
                {description && <p className="mt-0.5 text-xs text-gray-500">{description}</p>}
              </div>
              <button onClick={onClose} className={btn('ghost', 'icon') + ' -mr-2 -mt-1'} aria-label="Fechar"><X className="h-4 w-4" /></button>
            </div>
            {children && <div className="overflow-y-auto px-5 py-4">{children}</div>}
            {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-gray-100 bg-gray-50/60 px-5 py-3">{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ---------------- drawer (side sheet; bottom sheet on phones) ---------------- */

export function Drawer({ open, onClose, title, description, icon, children, footer }: {
  open: boolean; onClose: () => void; title: React.ReactNode; description?: React.ReactNode; icon?: React.ReactNode; children?: React.ReactNode; footer?: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[90] flex items-end justify-end sm:items-stretch" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <motion.div className="absolute inset-0 bg-gray-900/40 backdrop-blur-[2px]" onClick={onClose} />
          <motion.aside role="dialog" aria-modal="true"
            initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ type: 'spring', stiffness: 360, damping: 38 }}
            className="relative flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:h-full sm:max-h-none sm:max-w-md sm:rounded-none sm:rounded-l-2xl">
            <div className="flex items-start gap-3 border-b border-gray-100 px-5 py-4">
              {icon}
              <div className="min-w-0 flex-1">
                <h2 className="text-base font-semibold text-gray-900">{title}</h2>
                {description && <p className="mt-0.5 text-xs leading-relaxed text-gray-500">{description}</p>}
              </div>
              <button onClick={onClose} className={btn('ghost', 'icon') + ' -mr-2 -mt-1'} aria-label="Fechar"><X className="h-4 w-4" /></button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-5">{children}</div>
            {footer && <div className="flex flex-wrap items-center justify-end gap-2 border-t border-gray-100 bg-gray-50/60 px-5 py-3">{footer}</div>}
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
