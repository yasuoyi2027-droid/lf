'use client';
import { useState } from 'react';
import { Monitor, Smartphone } from 'lucide-react';
import { Segmented } from '../ui/select';

/** Shows a rendered e-mail inside a sandboxed iframe (no scripts), with a computer/phone width switch. */
export function EmailPreview({ html, subject, from }: { html: string; subject: string; from: string }) {
  const [mode, setMode] = useState<'desktop' | 'mobile'>('desktop');
  return (
    <div>
      <div className="flex flex-col gap-3 border-b border-gray-100 px-4 py-3 sm:flex-row sm:items-center sm:px-5">
        <div className="min-w-0 flex-1 text-[13px]">
          <p className="truncate"><span className="text-gray-500">De: </span><span className="font-medium text-gray-800">{from}</span></p>
          <p className="truncate"><span className="text-gray-500">Assunto: </span><span className="font-semibold text-gray-900">{subject}</span></p>
        </div>
        <Segmented size="sm" value={mode} onChange={setMode} layoutId="email-preview-mode" className="hidden sm:inline-flex"
          options={[{ value: 'desktop', label: 'Computador', icon: Monitor }, { value: 'mobile', label: 'Celular', icon: Smartphone }]} />
      </div>
      <div className="bg-[#f4f4f5] p-3 sm:p-5">
        <iframe title={`Prévia: ${subject}`} srcDoc={html} sandbox="" loading="lazy"
          className="mx-auto block h-[680px] w-full rounded-lg border border-gray-200 bg-white shadow-sm transition-[max-width] duration-300"
          style={{ maxWidth: mode === 'mobile' ? 390 : 720 }} />
      </div>
    </div>
  );
}
