'use client';
// Google-style search snippet with inline editing of title, description and URL.
import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Globe, Pencil } from 'lucide-react';
import { slugify } from '@/lib/admin/format';
import { Card, Field, inputCls, textareaCls } from '../ui/basic';
import { Counter } from './ui';

export function SeoCard({ seoTitle, seoDescription, handle, fallbackTitle, fallbackDescription, pathPrefix, onChange, storeName, handleHint }: {
  seoTitle: string | null; seoDescription: string | null; handle: string; fallbackTitle: string; fallbackDescription: string;
  /** e.g. "/produtos/" or "/parte-de-cima/" */
  pathPrefix: string;
  onChange: (patch: { seoTitle?: string | null; seoDescription?: string | null; handle?: string }) => void;
  storeName: string;
  handleHint?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [host, setHost] = useState('sualoja.com.br');
  useEffect(() => { setHost(location.host); }, []);
  const title = seoTitle || fallbackTitle || 'Título da página';
  const desc = seoDescription || fallbackDescription || 'Escreva uma descrição curta para aparecer no Google.';
  const crumbs = [host, ...`${pathPrefix}${handle || 'endereco'}`.split('/').filter(Boolean)];

  return (
    <Card>
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-gray-900">Como aparece no Google</h2>
          <p className="mt-0.5 text-xs text-gray-500">É assim que esta página aparece quando alguém pesquisa no Google.</p>
        </div>
        <button type="button" onClick={() => setEditing(e => !e)} className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-[#66253a] hover:bg-[#dcaeb5]/20">
          <Pencil className="h-3.5 w-3.5" /> {editing ? 'Pronto' : 'Editar'}
        </button>
      </div>
      <button type="button" onClick={() => setEditing(true)} className="block w-full rounded-xl border border-gray-100 bg-white p-3.5 text-left shadow-sm transition hover:border-gray-200 hover:shadow">
        <div className="mb-1 flex items-center gap-2">
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-gray-100 ring-1 ring-gray-200"><Globe className="h-3.5 w-3.5 text-gray-500" /></span>
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-[13px] text-gray-800">{storeName}</span>
            <span className="block truncate text-xs text-gray-500">{crumbs.join(' › ')}</span>
          </span>
        </div>
        <p className="line-clamp-1 text-[17px] leading-snug text-[#1a0dab]">{title}</p>
        <p className="mt-0.5 line-clamp-2 text-[13px] leading-snug text-gray-600">{desc}</p>
      </button>
      <AnimatePresence initial={false}>
        {editing && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="space-y-3.5 pt-4">
              <Field label={<span className="flex justify-between"><span>Título no Google</span><Counter n={(seoTitle ?? '').length} max={70} /></span>} htmlFor="seo-title"
                hint="Se deixar vazio, usamos o nome. Até 70 letras fica melhor.">
                <input id="seo-title" value={seoTitle ?? ''} onChange={e => onChange({ seoTitle: e.target.value || null })} placeholder={fallbackTitle} className={inputCls} maxLength={200} />
              </Field>
              <Field label={<span className="flex justify-between"><span>Texto no Google</span><Counter n={(seoDescription ?? '').length} max={160} /></span>} htmlFor="seo-desc"
                hint="Uma frase curta que dá vontade de clicar. Até 160 letras fica melhor.">
                <textarea id="seo-desc" value={seoDescription ?? ''} onChange={e => onChange({ seoDescription: e.target.value || null })} placeholder={fallbackDescription.slice(0, 160)} className={textareaCls} rows={3} maxLength={500} />
              </Field>
              <Field label="Endereço da página" htmlFor="seo-handle" hint={handleHint ?? 'O fim do link da página. Use só letras sem acento, números e tracinhos. Evite mudar: links antigos param de funcionar.'}>
                <div className="flex items-center overflow-hidden rounded-lg border border-gray-200 bg-gray-50 shadow-sm focus-within:border-[#7a2e3f] focus-within:ring-2 focus-within:ring-[#7a2e3f]/20">
                  <span className="max-w-[45%] shrink-0 truncate pl-3 text-sm text-gray-400">{pathPrefix}</span>
                  <input id="seo-handle" value={handle}
                    onChange={e => onChange({ handle: slugify(e.target.value.replace(/\s/g, '-')) + (e.target.value.endsWith('-') ? '-' : '') })}
                    className="h-10 min-w-0 flex-1 bg-white px-2 text-sm outline-none" />
                </div>
              </Field>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </Card>
  );
}
