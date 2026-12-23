'use client';
// One video per product: a file from the phone/computer or a YouTube link.
import { useRef, useState } from 'react';
import { upload, uploadPresigned } from '@vercel/blob/client';
import { motion } from 'motion/react';
import { Clapperboard, Trash2, UploadCloud } from 'lucide-react';
import { MAX_VIDEO_BYTES, VIDEO_TYPES } from '@/lib/admin/video';
import { parseVideo, youtubeId } from '@/lib/video';
import { inputCls } from '../ui/basic';
import { Button } from '../ui/controls';
import { useToast } from '../ui/feedback';

function putLocal(file: File, onProgress: (p: number) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', '/admin/produtos/video/');
    xhr.upload.onprogress = e => { if (e.lengthComputable) onProgress(e.loaded / e.total); };
    xhr.onload = () => { let b: { url?: string; error?: string } = {}; try { b = JSON.parse(xhr.responseText); } catch {} if (xhr.status === 200 && b.url) resolve(b.url); else reject(new Error(b.error || 'Não foi possível enviar o vídeo.')); };
    xhr.onerror = () => reject(new Error('Sem conexão. Tente de novo.'));
    xhr.send(file);
  });
}

export function ProductVideoField({ value, onChange }: { value: string | null; onChange: (v: string | null) => void }) {
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [link, setLink] = useState('');
  const v = parseVideo(value);

  async function send(f: File) {
    if (!(VIDEO_TYPES as readonly string[]).includes(f.type)) return toast.error('Envie um vídeo MP4 (ou MOV do iPhone).');
    if (f.size > MAX_VIDEO_BYTES) return toast.error('O vídeo tem mais de 60 MB. Corte ou diminua a qualidade.');
    setProgress(0.01);
    try {
      const r = await fetch('/admin/produtos/video/', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ask: true }) });
      const d = (await r.json().catch(() => ({}))) as { blob?: boolean; signed?: boolean; error?: string };
      if (!r.ok) throw new Error(d.error || 'Não foi possível enviar o vídeo.');
      const ext = f.type === 'video/webm' ? 'webm' : f.type === 'video/quicktime' ? 'mov' : 'mp4';
      onChange(d.blob
        ? (await (d.signed ? uploadPresigned : upload)(`videos/produto.${ext}`, f, { access: 'public', handleUploadUrl: '/admin/produtos/video/', contentType: f.type, onUploadProgress: e => setProgress(e.percentage / 100) })).url
        : await putLocal(f, setProgress));
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Não foi possível enviar o vídeo.'); }
    setProgress(null);
  }

  if (progress !== null) return (
    <div className="rounded-2xl bg-gray-50 px-4 py-5" role="status">
      <div className="h-2 overflow-hidden rounded-full bg-gray-200"><motion.div className="h-full rounded-full bg-[#7a2e3f]" animate={{ width: `${Math.round(progress * 100)}%` }} /></div>
      <p className="mt-2 text-center text-sm font-medium text-gray-700">Enviando o vídeo: {Math.round(progress * 100)}%</p>
    </div>
  );
  if (v) return (
    <div className="flex flex-wrap items-center gap-4">
      {v.kind === 'file' ? <video src={v.url} controls muted playsInline preload="metadata" className="h-56 rounded-xl bg-black" />
        : <a href={`https://youtu.be/${v.id}`} target="_blank" rel="noreferrer" className="flex h-24 items-center gap-3 rounded-xl bg-gray-50 px-5 text-sm font-medium text-gray-800"><Clapperboard className="h-6 w-6 text-[#7a2e3f]" />Vídeo do YouTube</a>}
      <Button className="text-red-600 hover:bg-red-50" onClick={() => onChange(null)}><Trash2 className="h-4 w-4" /> Tirar o vídeo</Button>
    </div>
  );
  return (
    <div className="space-y-3">
      <Button onClick={() => input.current?.click()}><UploadCloud className="h-4 w-4" /> Enviar vídeo</Button>
      <div>
        <label htmlFor="p-video" className="mb-1.5 block text-sm font-medium text-gray-800">Ou cole o link do YouTube</label>
        <div className="flex gap-2">
          <input id="p-video" value={link} onChange={e => setLink(e.target.value)} placeholder="https://youtube.com/shorts/…" className={inputCls} />
          <Button disabled={!link.trim()} onClick={() => { if (youtubeId(link)) { onChange(link.trim()); setLink(''); } else toast.error('Esse link não é de um vídeo do YouTube.'); }}>Usar</Button>
        </div>
      </div>
      <input ref={input} type="file" accept={VIDEO_TYPES.join(',')} className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) void send(f); e.target.value = ''; }} />
    </div>
  );
}
