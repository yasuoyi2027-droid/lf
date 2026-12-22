'use client';
// Product photos: drag to reorder, drop many files with real upload progress, click a photo to see it big.
import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronLeft, ChevronRight, GripVertical, ImagePlus, Star, Trash2, UploadCloud } from 'lucide-react';
import { cx, inputCls } from '../ui/basic';
import { Button } from '../ui/controls';
import { Modal, useToast } from '../ui/feedback';
import { shrinkImage } from '@/lib/shrink-image';
import { useSortable } from './sortable';

export type MediaImage = { key: string; id?: number; url: string; alt: string | null; width: number | null; height: number | null };
type Uploading = { id: string; name: string; progress: number; preview: string };

const ACCEPT = ['image/jpeg', 'image/png', 'image/webp'];
const MAX = 30 * 1024 * 1024; // bigger photos are made smaller here, before sending

/** XHR upload so we can show real progress. */
function upload(file: File, folder: string, onProgress: (p: number) => void): Promise<{ url: string; width: number | null; height: number | null }> {
  return new Promise((resolve, reject) => {
    const fd = new FormData();
    fd.set('file', file);
    fd.set('folder', folder);
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/admin/produtos/upload/');
    xhr.upload.onprogress = e => { if (e.lengthComputable) onProgress(Math.min(0.95, e.loaded / e.total)); };
    xhr.onload = () => {
      let body: { url?: string; width?: number | null; height?: number | null; error?: string } = {};
      try { body = JSON.parse(xhr.responseText); } catch {}
      if (xhr.status === 200 && body.url) resolve({ url: body.url, width: body.width ?? null, height: body.height ?? null });
      else reject(new Error(body.error || 'Não foi possível enviar a foto.'));
    };
    xhr.onerror = () => reject(new Error('Sem conexão. Tente de novo.'));
    xhr.send(fd);
  });
}

export function ProductMedia({ images, onChange }: { images: MediaImage[]; onChange: (imgs: MediaImage[]) => void }) {
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<Uploading[]>([]);
  const [over, setOver] = useState(false);
  const [view, setView] = useState<number | null>(null);
  const latest = useRef(images);
  useEffect(() => { latest.current = images; }, [images]);
  const sortable = useSortable(images.map(i => i.key), keys => onChange(keys.map(k => images.find(i => i.key === k)!).filter(Boolean)));
  const ordered = sortable.order.map(k => images.find(i => i.key === k)).filter((i): i is MediaImage => !!i);

  async function addFiles(list: FileList | File[]) {
    const files = [...list];
    for (const f of files) {
      if (!ACCEPT.includes(f.type)) { toast.error(`“${f.name}” não é uma foto aceita. Use JPG, PNG ou WEBP.`); continue; }
      if (f.size > MAX) { toast.error(`“${f.name}” é muito grande (mais de 30 MB).`); continue; }
      const id = Math.random().toString(36).slice(2);
      const preview = URL.createObjectURL(f);
      setBusy(b => [...b, { id, name: f.name, progress: 0.02, preview }]);
      shrinkImage(f).then(small => upload(small, 'products', p => setBusy(b => b.map(x => (x.id === id ? { ...x, progress: p } : x)))))
        .then(r => {
          setBusy(b => b.map(x => (x.id === id ? { ...x, progress: 1 } : x)));
          // several photos can finish before React re-renders: keep the list in the ref so none is lost
          const next = [...latest.current, { key: r.url, url: r.url, alt: null, width: r.width, height: r.height }];
          latest.current = next;
          onChange(next);
          setTimeout(() => { setBusy(b => b.filter(x => x.id !== id)); URL.revokeObjectURL(preview); }, 250);
        })
        .catch((e: Error) => { toast.error(`“${f.name}”: ${e.message}`); setBusy(b => b.filter(x => x.id !== id)); URL.revokeObjectURL(preview); });
    }
  }

  const empty = images.length === 0 && busy.length === 0;
  return (
    <div onDragOver={e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOver(true); } }}
      onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false); }}
      onDrop={e => { if (e.dataTransfer.files.length) { e.preventDefault(); setOver(false); addFiles(e.dataTransfer.files); } }}
      className="relative">
      {empty ? (
        <button type="button" onClick={() => input.current?.click()}
          className={cx('flex w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-6 py-10 text-center transition',
            over ? 'border-[#7a2e3f] bg-[#dcaeb5]/15' : 'border-gray-300 bg-gray-50/60 hover:border-[#7a2e3f] hover:bg-[#dcaeb5]/10')}>
          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-white text-[#7a2e3f] shadow-sm ring-1 ring-gray-200"><UploadCloud className="h-7 w-7" /></span>
          <span className="text-base font-semibold text-gray-900">Adicionar fotos</span>
          <span className="text-sm text-gray-500">Clique aqui ou arraste as fotos do computador para cá.<br />Pode mandar várias de uma vez.</span>
        </button>
      ) : (
        <ul ref={sortable.containerRef} className="relative grid grid-cols-3 gap-2.5 sm:grid-cols-4 xl:grid-cols-5">
          {ordered.map((img, i) => {
            const active = sortable.activeKey === img.key;
            const b = sortable.bind(img.key);
            return (
              <motion.li key={img.key} ref={b.ref} onPointerDown={b.onPointerDown} layout={!active}
                initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: active ? 1.05 : 1 }} transition={{ type: 'spring', stiffness: 520, damping: 40 }}
                style={active ? { x: sortable.x, y: sortable.y, zIndex: 20 } : undefined}
                className={cx('group relative aspect-[3/4] select-none overflow-hidden rounded-xl bg-gray-100 ring-1 sm:cursor-grab', i === 0 ? 'ring-2 ring-[#7a2e3f]' : 'ring-gray-200',
                  active && 'cursor-grabbing shadow-2xl')}>
                <div role="button" tabIndex={0} onClick={() => setView(i)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setView(i); } }}
                  className="absolute inset-0 z-[1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#7a2e3f]" aria-label={`Ver foto ${i + 1} grande`} />
                <Image src={img.url} alt={img.alt ?? ''} fill sizes="160px" loading={i < 6 ? 'eager' : undefined} draggable={false} className="pointer-events-none object-cover" />
                {i === 0 && <span className="absolute left-2 top-2 z-[2] rounded-md bg-[#7a2e3f] px-2 py-0.5 text-[11px] font-semibold text-white shadow">Foto principal</span>}
                <button type="button" data-drag-handle aria-label={`Arrastar foto ${i + 1}`} onKeyDown={sortable.onHandleKey(img.key)}
                  className="absolute bottom-1.5 left-1.5 z-[2] grid h-8 w-8 touch-none place-items-center rounded-lg bg-white/95 text-gray-600 shadow transition sm:opacity-0 sm:group-hover:opacity-100">
                  <GripVertical className="h-4 w-4" />
                </button>
                <button type="button" onClick={() => onChange(images.filter(x => x.key !== img.key))} aria-label={`Apagar foto ${i + 1}`} title="Apagar foto"
                  className="absolute right-1.5 top-1.5 z-[2] grid h-8 w-8 place-items-center rounded-lg bg-white/95 text-red-600 shadow transition sm:opacity-0 sm:group-hover:opacity-100">
                  <Trash2 className="h-4 w-4" />
                </button>
              </motion.li>
            );
          })}
          {busy.map(u => (
            <li key={u.id} className="relative aspect-[3/4] overflow-hidden rounded-xl bg-gray-100 ring-1 ring-gray-200">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={u.preview} alt="" className="h-full w-full object-cover opacity-50 blur-[1px]" />
              <div className="absolute inset-x-2 bottom-2">
                <div className="h-1.5 overflow-hidden rounded-full bg-white/80"><motion.div className="h-full rounded-full bg-[#7a2e3f]" animate={{ width: `${Math.round(u.progress * 100)}%` }} transition={{ ease: 'easeOut' }} /></div>
                <p className="mt-1 text-center text-[11px] font-semibold text-gray-800">{u.progress >= 1 ? 'Pronto!' : `Enviando ${Math.round(u.progress * 100)}%`}</p>
              </div>
            </li>
          ))}
          <li>
            <button type="button" onClick={() => input.current?.click()}
              className={cx('flex aspect-[3/4] w-full flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed text-gray-500 transition',
                over ? 'border-[#7a2e3f] bg-[#dcaeb5]/15 text-[#66253a]' : 'border-gray-300 hover:border-[#7a2e3f] hover:bg-[#dcaeb5]/10 hover:text-[#66253a]')}>
              <ImagePlus className="h-6 w-6" /><span className="px-2 text-center text-xs font-medium leading-tight">Adicionar<br />fotos</span>
            </button>
          </li>
        </ul>
      )}
      {!empty && <p className="mt-2.5 text-[13px] text-gray-500">A primeira é a foto principal. Segure e arraste para mudar a ordem. Clique numa foto para ver grande.</p>}
      <AnimatePresence>
        {over && !empty && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="pointer-events-none absolute inset-0 z-10 grid place-items-center rounded-2xl border-2 border-dashed border-[#7a2e3f] bg-white/85 text-base font-semibold text-[#5a1f2d]">
            Solte as fotos aqui
          </motion.div>
        )}
      </AnimatePresence>
      <input ref={input} type="file" accept={ACCEPT.join(',')} multiple className="hidden" onChange={e => { if (e.target.files) addFiles(e.target.files); e.target.value = ''; }} />
      <Lightbox images={images} index={view} onIndex={setView} onChange={onChange} />
    </div>
  );
}

function Lightbox({ images, index, onIndex, onChange }: { images: MediaImage[]; index: number | null; onIndex: (i: number | null) => void; onChange: (imgs: MediaImage[]) => void }) {
  const img = index != null ? images[index] : null;
  useEffect(() => {
    if (index == null) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === 'INPUT') return;
      if (e.key === 'ArrowLeft' && index > 0) onIndex(index - 1);
      if (e.key === 'ArrowRight' && index < images.length - 1) onIndex(index + 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [index, images.length, onIndex]);
  return (
    <Modal open={!!img} onClose={() => onIndex(null)} title={index != null ? `Foto ${index + 1} de ${images.length}` : ''} size="xl"
      footer={img && index != null && <>
        <Button className="mr-auto text-red-600 hover:bg-red-50" onClick={() => { onChange(images.filter((_, j) => j !== index)); onIndex(images.length > 1 ? Math.max(0, index - 1) : null); }}><Trash2 className="h-4 w-4" /> Apagar foto</Button>
        {index > 0 && <Button onClick={() => { const next = [img, ...images.filter((_, j) => j !== index)]; onChange(next); onIndex(0); }}><Star className="h-4 w-4" /> Usar como principal</Button>}
        <Button variant="primary" onClick={() => onIndex(null)}>Pronto</Button>
      </>}>
      {img && index != null && (
        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_240px]">
          <div className="relative overflow-hidden rounded-xl bg-gray-100">
            <div className="relative mx-auto aspect-[3/4] max-h-[62dvh]">
              <Image src={img.url} alt={img.alt ?? ''} fill sizes="(max-width: 768px) 100vw, 640px" className="object-contain" quality={85} />
            </div>
            {index > 0 && <button type="button" onClick={() => onIndex(index - 1)} className="absolute left-2 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/95 shadow" aria-label="Foto anterior"><ChevronLeft className="h-5 w-5" /></button>}
            {index < images.length - 1 && <button type="button" onClick={() => onIndex(index + 1)} className="absolute right-2 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/95 shadow" aria-label="Próxima foto"><ChevronRight className="h-5 w-5" /></button>}
          </div>
          <div className="space-y-3">
            <label className="block text-sm font-medium text-gray-800" htmlFor="img-alt">Descreva a foto (opcional)</label>
            <textarea id="img-alt" rows={3} value={img.alt ?? ''} onChange={e => onChange(images.map((x, j) => (j === index ? { ...x, alt: e.target.value || null } : x)))}
              placeholder="Ex.: Vestido preto de alcinha, visto de frente" className={inputCls.replace('h-10', 'min-h-20 py-2')} />
            <p className="text-[13px] text-gray-500">Ajuda o Google e pessoas com deficiência visual.</p>
            {img.width && img.height && <p className="text-xs text-gray-400">{img.width} × {img.height} px</p>}
            <div className="grid grid-cols-4 gap-1.5 pt-1">
              {images.map((x, j) => (
                <button key={x.key} type="button" onClick={() => onIndex(j)} className={cx('relative aspect-[3/4] overflow-hidden rounded-md ring-2', j === index ? 'ring-[#7a2e3f]' : 'ring-transparent opacity-70 hover:opacity-100')} aria-label={`Ver foto ${j + 1}`}>
                  <Image src={x.url} alt="" fill sizes="56px" className="object-cover" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
