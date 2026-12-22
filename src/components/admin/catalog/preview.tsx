'use client';
// Live preview of a store page (iframe) in a phone frame or scaled desktop, docked on the right (desktop) or as a sheet (phone).
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ExternalLink, EyeOff, Monitor, RotateCw, Smartphone, X } from 'lucide-react';
import { cx } from '../ui/basic';
import { Segmented, Skeleton } from './ui';

type Device = 'phone' | 'desktop';
const PHONE_W = 390;
const DESKTOP_W = 1280;

function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

function useIsDesktop() {
  const [v, setV] = useState(false);
  useEffect(() => {
    const m = window.matchMedia('(min-width: 1024px)');
    const on = () => setV(m.matches);
    on();
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return v;
}

/** The framed iframe. `reloadKey` changes → reload (after each save). */
function Frame({ url, device, reloadKey, unavailable, fill }: { url: string | null; device: Device; reloadKey: number; unavailable?: React.ReactNode; fill?: boolean }) {
  const [box, size] = useSize<HTMLDivElement>();
  const [loaded, setLoaded] = useState<string | null>(null);
  const frameKey = `${url}|${reloadKey}|${device}`;
  const loading = loaded !== frameKey;

  let content: React.ReactNode = null;
  if (!url) {
    content = (
      <div className="grid h-full place-items-center p-8 text-center">
        <div>
          <span className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-white text-gray-400 shadow-sm ring-1 ring-gray-200"><EyeOff className="h-5 w-5" /></span>
          <p className="mx-auto max-w-64 text-sm text-gray-600">{unavailable}</p>
        </div>
      </div>
    );
  } else if (size.w > 0) {
    const iframe = (w: number, h: number, scale: number, rounded: string) => (
      <div className={cx('relative overflow-hidden bg-white', rounded)} style={{ width: w * scale, height: h * scale }}>
        <iframe key={frameKey} src={url} title="Prévia da loja" onLoad={() => setLoaded(frameKey)}
          className="absolute left-0 top-0 origin-top-left border-0" style={{ width: w, height: h, transform: `scale(${scale})` }} />
        <AnimatePresence>
          {loading && (
            <motion.div initial={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }} className="absolute inset-0 space-y-3 bg-white p-4">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-4 w-1/2" />
              <div className="grid grid-cols-2 gap-3 pt-2">{Array.from({ length: 4 }, (_, i) => <div key={i} className="space-y-2"><Skeleton className="aspect-[3/4] w-full" /><Skeleton className="h-3 w-3/4" /><Skeleton className="h-3 w-1/3" /></div>)}</div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
    if (device === 'phone' && fill) {
      content = iframe(size.w, size.h, 1, '');
    } else if (device === 'phone') {
      const pad = 24, bezel = 10;
      const scale = Math.min(1, (size.w - pad * 2 - bezel * 2) / PHONE_W);
      const h = (size.h - pad * 2 - bezel * 2) / scale;
      content = (
        <div className="flex h-full items-start justify-center" style={{ paddingTop: pad }}>
          <div className="rounded-[34px] bg-gray-900 shadow-2xl shadow-gray-900/25 ring-1 ring-black/10" style={{ padding: bezel }}>
            {iframe(PHONE_W, h, scale, 'rounded-[26px]')}
          </div>
        </div>
      );
    } else {
      const pad = fill ? 0 : 16;
      const scale = (size.w - pad * 2) / DESKTOP_W;
      const h = (size.h - pad * 2 - 22) / scale;
      content = (
        <div className="flex h-full justify-center" style={{ padding: pad }}>
          <div className="overflow-hidden rounded-xl shadow-xl shadow-gray-900/15 ring-1 ring-gray-200">
            <div className="flex h-[22px] items-center gap-1 bg-gray-100 px-2.5">{[0, 1, 2].map(i => <span key={i} className="h-2 w-2 rounded-full bg-gray-300" />)}</div>
            {iframe(DESKTOP_W, h, scale, '')}
          </div>
        </div>
      );
    }
  }
  return <div ref={box} className="relative min-h-0 flex-1 overflow-hidden bg-[#f1eeef]">{content}</div>;
}

function Toolbar({ device, setDevice, url, onReload, onClose }: { device: Device; setDevice: (d: Device) => void; url: string | null; onReload: () => void; onClose: () => void }) {
  return (
    <div className="flex h-14 shrink-0 items-center gap-2 border-b border-gray-200 bg-white px-3">
      <Segmented size="sm" label="Tamanho da tela" value={device} onChange={setDevice} options={[
        { value: 'phone', label: <><Smartphone className="h-3.5 w-3.5" /> Celular</>, title: 'Como aparece no celular' },
        { value: 'desktop', label: <><Monitor className="h-3.5 w-3.5" /> Computador</>, title: 'Como aparece no computador' },
      ]} />
      <div className="flex-1" />
      <button type="button" onClick={onReload} disabled={!url} className="grid h-8 w-8 place-items-center rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-900 disabled:opacity-40" title="Recarregar" aria-label="Recarregar prévia"><RotateCw className="h-4 w-4" /></button>
      {url && <a href={url} target="_blank" rel="noreferrer" className="grid h-8 w-8 place-items-center rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-900" title="Abrir em nova aba" aria-label="Abrir na loja em nova aba"><ExternalLink className="h-4 w-4" /></a>}
      <button type="button" onClick={onClose} className="grid h-8 w-8 place-items-center rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-900" aria-label="Fechar prévia"><X className="h-4 w-4" /></button>
    </div>
  );
}

export const PREVIEW_DOCK_W = 440;

/** Right padding for the editor while the dock is open on desktop, so nothing hides behind it. */
export function useDockPadding(open: boolean) {
  const desktop = useIsDesktop();
  return open && desktop ? PREVIEW_DOCK_W - 16 : 0;
}

/**
 * Preview dock. Desktop (≥1024px): panel fixed on the right, the editor stays usable.
 * Phone: full-screen sheet.
 */
export function PreviewDock({ open, onClose, url, reloadKey, unavailable, note }: {
  open: boolean; onClose: () => void; url: string | null; reloadKey: number; unavailable?: React.ReactNode; note?: React.ReactNode;
}) {
  const [device, setDevice] = useState<Device>('phone');
  const [manual, setManual] = useState(0);
  const desktop = useIsDesktop();
  const key = reloadKey * 1000 + manual;
  useEffect(() => {
    if (!open || desktop) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [open, desktop]);

  return (
    <AnimatePresence>
      {open && (desktop ? (
        <motion.aside key="dock" initial={{ x: PREVIEW_DOCK_W + 20 }} animate={{ x: 0 }} exit={{ x: PREVIEW_DOCK_W + 20 }} transition={{ type: 'spring', stiffness: 360, damping: 38 }}
          className="fixed bottom-0 right-0 top-14 z-[25] flex flex-col border-l border-gray-200 bg-white shadow-[-12px_0_32px_-16px_rgba(16,24,40,.18)]" style={{ width: PREVIEW_DOCK_W }}
          aria-label="Prévia da loja">
          <Toolbar device={device} setDevice={setDevice} url={url} onReload={() => setManual(m => m + 1)} onClose={onClose} />
          <Frame url={url} device={device} reloadKey={key} unavailable={unavailable} />
          {note && <div className="shrink-0 border-t border-gray-200 bg-white px-4 py-2.5 text-xs text-gray-500">{note}</div>}
        </motion.aside>
      ) : (
        <motion.div key="sheet" className="fixed inset-0 z-[90] flex flex-col justify-end" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-gray-900/40" onClick={onClose} />
          <motion.div initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', stiffness: 360, damping: 38 }}
            className="relative flex h-[94dvh] flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl" role="dialog" aria-modal="true" aria-label="Prévia da loja">
            <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-gray-300" />
            <Toolbar device={device} setDevice={setDevice} url={url} onReload={() => setManual(m => m + 1)} onClose={onClose} />
            <Frame url={url} device={device} reloadKey={key} unavailable={unavailable} fill />
            {note && <div className="shrink-0 border-t border-gray-200 bg-white px-4 py-2.5 pb-[max(.625rem,env(safe-area-inset-bottom))] text-xs text-gray-500">{note}</div>}
          </motion.div>
        </motion.div>
      ))}
    </AnimatePresence>
  );
}
