'use client';
import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { AnimatePresence, motion } from 'motion/react';
import { Bold, Code, Heading3, ImagePlus, Italic, Link2, List, ListOrdered, RemoveFormatting, Trash2, Underline, Upload, X } from 'lucide-react';
import { shrinkImage } from '@/lib/shrink-image';
import { uploadImageAction } from '@/lib/admin/actions/products';
import { cx, inputCls, textareaCls } from './basic';
import { Spinner } from './controls';
import { useToast } from './feedback';

/* ---------------- rich text (contentEditable + HTML source toggle) ---------------- */

export function RichText({ value, onChange, placeholder, minHeight = 180 }: { value: string; onChange: (html: string) => void; placeholder?: string; minHeight?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [source, setSource] = useState(false);
  const last = useRef(value);
  useEffect(() => {
    // only push external changes into the DOM (avoids caret jumps while typing)
    if (ref.current && value !== last.current) { ref.current.innerHTML = value; last.current = value; }
  }, [value]);
  useEffect(() => { if (ref.current && !source) ref.current.innerHTML = last.current; }, [source]);

  const exec = (cmd: string, arg?: string) => {
    ref.current?.focus();
    document.execCommand(cmd, false, arg);
    emit();
  };
  const emit = () => { const html = ref.current?.innerHTML ?? ''; last.current = html; onChange(html === '<br>' ? '' : html); };
  const tools: { icon: typeof Bold; label: string; run: () => void }[] = [
    { icon: Bold, label: 'Negrito', run: () => exec('bold') },
    { icon: Italic, label: 'Itálico', run: () => exec('italic') },
    { icon: Underline, label: 'Sublinhado', run: () => exec('underline') },
    { icon: Heading3, label: 'Subtítulo', run: () => exec('formatBlock', '<h3>') },
    { icon: List, label: 'Lista', run: () => exec('insertUnorderedList') },
    { icon: ListOrdered, label: 'Lista numerada', run: () => exec('insertOrderedList') },
    { icon: Link2, label: 'Link', run: () => { const url = window.prompt('Endereço do link (https://… ou /pagina/)'); if (url) exec('createLink', url); } },
    { icon: RemoveFormatting, label: 'Limpar formatação', run: () => { exec('removeFormat'); exec('formatBlock', '<p>'); } },
  ];

  return (
    <div className="overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm focus-within:border-[#7a2e3f] focus-within:ring-2 focus-within:ring-[#7a2e3f]/20">
      <div className="flex flex-wrap items-center gap-0.5 border-b border-gray-100 bg-gray-50/70 px-1.5 py-1">
        {tools.map(t => (
          <button key={t.label} type="button" title={t.label} aria-label={t.label} disabled={source} onMouseDown={e => e.preventDefault()} onClick={t.run}
            className="grid h-8 w-8 place-items-center rounded-md text-gray-600 hover:bg-white hover:text-gray-900 hover:shadow-sm disabled:opacity-30">
            <t.icon className="h-4 w-4" />
          </button>
        ))}
        <div className="flex-1" />
        <button type="button" onClick={() => setSource(s => !s)} className={cx('flex h-8 items-center gap-1.5 rounded-md px-2 text-xs font-medium', source ? 'bg-gray-900 text-white' : 'text-gray-600 hover:bg-white hover:shadow-sm')}>
          <Code className="h-3.5 w-3.5" /> HTML
        </button>
      </div>
      {source ? (
        <textarea value={value} onChange={e => { last.current = e.target.value; onChange(e.target.value); }} spellCheck={false}
          className="block w-full resize-y bg-white p-3 font-mono text-xs text-gray-800 outline-none" style={{ minHeight }} />
      ) : (
        <div ref={ref} contentEditable suppressContentEditableWarning onInput={emit} onBlur={emit} data-placeholder={placeholder}
          className="prose-admin max-w-none overflow-y-auto p-3 text-sm leading-relaxed text-gray-800 outline-none empty:before:text-gray-400 empty:before:content-[attr(data-placeholder)] [&_a]:text-[#66253a] [&_a]:underline [&_h3]:mb-1 [&_h3]:mt-3 [&_h3]:text-base [&_h3]:font-semibold [&_li]:my-0.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:my-1.5 [&_ul]:list-disc [&_ul]:pl-5"
          style={{ minHeight, maxHeight: 520 }} />
      )}
    </div>
  );
}

/* ---------------- chips input (tags, option values) ---------------- */

export function ChipsInput({ value, onChange, placeholder, lower }: { value: string[]; onChange: (v: string[]) => void; placeholder?: string; lower?: boolean }) {
  const [text, setText] = useState('');
  const add = (raw: string) => {
    const parts = raw.split(',').map(s => (lower ? s.trim().toLowerCase() : s.trim())).filter(Boolean);
    const next = [...value];
    for (const p of parts) if (!next.some(v => v.toLowerCase() === p.toLowerCase())) next.push(p);
    if (next.length !== value.length) onChange(next);
    setText('');
  };
  return (
    <div className="flex min-h-10 flex-wrap items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2 py-1.5 shadow-sm focus-within:border-[#7a2e3f] focus-within:ring-2 focus-within:ring-[#7a2e3f]/20">
      <AnimatePresence initial={false}>
        {value.map(v => (
          <motion.span key={v} layout initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }}
            className="inline-flex items-center gap-1 rounded-md bg-[#dcaeb5]/30 py-0.5 pl-2 pr-1 text-xs font-medium text-[#5a1f2d]">
            {v}
            <button type="button" onClick={() => onChange(value.filter(x => x !== v))} className="rounded p-0.5 hover:bg-[#dcaeb5]/50" aria-label={`Remover ${v}`}><X className="h-3 w-3" /></button>
          </motion.span>
        ))}
      </AnimatePresence>
      <input value={text} onChange={e => { if (e.target.value.includes(',')) add(e.target.value); else setText(e.target.value); }} placeholder={value.length ? '' : placeholder}
        onKeyDown={e => {
          if (e.key === 'Enter') { e.preventDefault(); add(text); }
          if (e.key === 'Backspace' && !text && value.length) onChange(value.slice(0, -1));
        }}
        onBlur={() => text && add(text)} className="min-w-24 flex-1 bg-transparent px-1 py-0.5 text-sm outline-none placeholder:text-gray-400" />
    </div>
  );
}

/* ---------------- uploads ---------------- */

type Uploaded = { url: string; width: number | null; height: number | null };
const ACCEPT = 'image/jpeg,image/png,image/webp';

export function useUpload(folder: string) {
  const toast = useToast();
  const [busy, setBusy] = useState(0);
  async function upload(files: FileList | File[]): Promise<Uploaded[]> {
    const out: Uploaded[] = [];
    const list = [...files];
    setBusy(b => b + list.length);
    for (const f of list) {
      try {
        if (!ACCEPT.split(',').includes(f.type)) { toast.error(`"${f.name}": envie JPG, PNG ou WEBP.`); continue; }
        if (f.size > 30 * 1024 * 1024) { toast.error(`"${f.name}" é maior que 30 MB.`); continue; }
        const fd = new FormData();
        fd.set('file', await shrinkImage(f));
        fd.set('folder', folder);
        const r = await uploadImageAction(fd);
        if (r.ok && r.data) out.push(r.data);
        else if (!r.ok) toast.error(r.error);
      } catch {
        toast.error(`Falha ao enviar "${f.name}".`);
      } finally {
        setBusy(b => b - 1);
      }
    }
    return out;
  }
  return { upload, busy };
}

/** One image (banner, logo, collection cover). */
export function SingleImageField({ value, onChange, folder, aspect = 'aspect-[16/7]', hint, contain }: { value: string | null; onChange: (url: string | null, meta?: Uploaded) => void; folder: string; aspect?: string; hint?: string; contain?: boolean }) {
  const { upload, busy } = useUpload(folder);
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const pick = async (files: FileList | null) => { if (!files?.length) return; const [r] = await upload([files[0]]); if (r) onChange(r.url, r); };
  return (
    <div>
      <div onDragOver={e => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={e => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files); }}
        className={cx('group relative overflow-hidden rounded-xl border-2 border-dashed transition', aspect, over ? 'border-[#7a2e3f] bg-[#dcaeb5]/15' : 'border-gray-200 bg-gray-50', contain && 'bg-[repeating-conic-gradient(#f3f4f6_0%_25%,#fff_0%_50%)] [background-size:16px_16px]')}>
        {value ? (
          <>
            <Image src={value} alt="" fill sizes="600px" loading="eager" className={contain ? 'object-contain p-3' : 'object-cover'} />
            <div className="absolute inset-0 flex items-center justify-center gap-2 bg-gray-900/40 opacity-0 transition group-hover:opacity-100">
              <button type="button" onClick={() => input.current?.click()} className="rounded-lg bg-white px-3 py-1.5 text-xs font-medium text-gray-900 shadow">Trocar</button>
              <button type="button" onClick={() => onChange(null)} className="rounded-lg bg-white px-3 py-1.5 text-xs font-medium text-red-600 shadow">Remover</button>
            </div>
          </>
        ) : (
          <button type="button" onClick={() => input.current?.click()} className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 text-gray-500 hover:text-gray-700">
            <Upload className="h-5 w-5" /><span className="text-xs font-medium">Clique ou arraste a imagem</span>
          </button>
        )}
        {busy > 0 && <div className="absolute inset-0 grid place-items-center bg-white/70"><Spinner className="h-6 w-6 text-[#7a2e3f]" /></div>}
      </div>
      {hint && <p className="mt-1.5 text-xs text-gray-500">{hint}</p>}
      <input ref={input} type="file" accept={ACCEPT} className="hidden" onChange={e => { pick(e.target.files); e.target.value = ''; }} />
    </div>
  );
}

export type GalleryImage = { key: string; id?: number; url: string; alt: string | null; width: number | null; height: number | null };

/** Product gallery: multi upload, drag & drop reorder, delete. First image = cover. */
export function GalleryField({ images, onChange, folder = 'products' }: { images: GalleryImage[]; onChange: (imgs: GalleryImage[]) => void; folder?: string }) {
  const { upload, busy } = useUpload(folder);
  const input = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const [overZone, setOverZone] = useState(false);

  const addFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    const up = await upload(files);
    if (up.length) onChange([...images, ...up.map(u => ({ key: u.url, url: u.url, alt: null, width: u.width, height: u.height }))]);
  };
  const move = (from: number, to: number) => {
    if (from === to || to < 0 || to >= images.length) return;
    const next = [...images];
    const [it] = next.splice(from, 1);
    next.splice(to, 0, it);
    onChange(next);
  };

  return (
    <div onDragOver={e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOverZone(true); } }} onDragLeave={() => setOverZone(false)}
      onDrop={e => { if (e.dataTransfer.files.length) { e.preventDefault(); setOverZone(false); addFiles(e.dataTransfer.files); } }}
      className={cx('rounded-xl transition', overZone && 'bg-[#dcaeb5]/15 ring-2 ring-[#7a2e3f]/40')}>
      <motion.ul layout className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 lg:grid-cols-5">
        {images.map((img, i) => (
          <motion.li key={img.key} layout transition={{ type: 'spring', stiffness: 500, damping: 40 }}
            className={cx('group relative aspect-[3/4] overflow-hidden rounded-xl bg-gray-100 ring-1 ring-gray-200', i === 0 && 'ring-2 ring-[#7a2e3f]/60', drag === i && 'opacity-40')}>
            <div draggable onDragStart={e => { setDrag(i); e.dataTransfer.effectAllowed = 'move'; }} onDragEnd={() => setDrag(null)}
              onDragOver={e => { if (drag != null) { e.preventDefault(); if (drag !== i) { move(drag, i); setDrag(i); } } }}
              className="absolute inset-0 cursor-grab active:cursor-grabbing" aria-label={`Foto ${i + 1}: arraste para reordenar`} />
            <Image src={img.url} alt={img.alt ?? ''} fill sizes="160px" loading={i < 5 ? 'eager' : undefined} className="pointer-events-none -z-0 object-cover" draggable={false} />
            {i === 0 && <span className="absolute left-1.5 top-1.5 rounded-md bg-[#7a2e3f] px-1.5 py-0.5 text-[10px] font-semibold text-white">Capa</span>}
            <span className="absolute bottom-1.5 left-1.5 rounded bg-black/50 px-1 text-[10px] font-medium text-white">{i + 1}</span>
            <div className="absolute right-1.5 top-1.5 flex gap-1 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100">
              <button type="button" onClick={() => onChange(images.filter((_, j) => j !== i))} className="grid h-7 w-7 place-items-center rounded-lg bg-white/95 text-red-600 shadow hover:bg-white" aria-label="Excluir imagem"><Trash2 className="h-3.5 w-3.5" /></button>
            </div>
            <div className="absolute bottom-1.5 right-1.5 flex gap-1 sm:hidden">
              <button type="button" onClick={() => move(i, i - 1)} disabled={i === 0} className="h-6 w-6 rounded bg-white/95 text-xs shadow disabled:opacity-40" aria-label="Mover para a esquerda">‹</button>
              <button type="button" onClick={() => move(i, i + 1)} disabled={i === images.length - 1} className="h-6 w-6 rounded bg-white/95 text-xs shadow disabled:opacity-40" aria-label="Mover para a direita">›</button>
            </div>
          </motion.li>
        ))}
        {Array.from({ length: busy }).map((_, i) => (
          <li key={'busy' + i} className="grid aspect-[3/4] place-items-center rounded-xl bg-gray-50 ring-1 ring-gray-200"><Spinner className="h-5 w-5 text-[#7a2e3f]" /></li>
        ))}
        <li>
          <button type="button" onClick={() => input.current?.click()} className="flex aspect-[3/4] w-full flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-gray-200 text-gray-500 transition hover:border-[#7a2e3f] hover:bg-[#dcaeb5]/10 hover:text-[#66253a]">
            <ImagePlus className="h-5 w-5" /><span className="px-2 text-center text-[11px] font-medium leading-tight">Adicionar fotos</span>
          </button>
        </li>
      </motion.ul>
      <p className="mt-2 text-xs text-gray-500">Arraste as fotos para reordenar. A primeira é a capa. JPG, PNG ou WEBP até 30 MB.</p>
      <input ref={input} type="file" accept={ACCEPT} multiple className="hidden" onChange={e => { addFiles(e.target.files); e.target.value = ''; }} />
    </div>
  );
}

export function MoneyInput({ cents, onChange, placeholder, className, id, 'aria-label': ariaLabel }: { cents: number | null; onChange: (c: number | null) => void; placeholder?: string; className?: string; id?: string; 'aria-label'?: string }) {
  const fmt = (c: number | null) => (c == null ? '' : (c / 100).toFixed(2).replace('.', ','));
  const [text, setText] = useState(fmt(cents));
  const lastCents = useRef(cents);
  useEffect(() => { if (cents !== lastCents.current) { setText(fmt(cents)); lastCents.current = cents; } }, [cents]);
  return (
    <div className={cx('relative', className)}>
      <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-gray-400">R$</span>
      <input id={id} inputMode="decimal" value={text} placeholder={placeholder} aria-label={ariaLabel}
        onChange={e => {
          const t = e.target.value.replace(/[^\d,.]/g, '');
          setText(t);
          const n = t ? Math.round(Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t) * 100) : null;
          const c = n != null && Number.isFinite(n) ? n : null;
          lastCents.current = c;
          onChange(c);
        }}
        onBlur={() => setText(fmt(lastCents.current))}
        className={inputCls + ' pl-8 tabular-nums'} />
    </div>
  );
}

