'use client';
import Link from 'next/link';
import { ArrowLeft, ExternalLink, Smartphone } from 'lucide-react';
import { cx } from '../ui/basic';

/** Top of an editor page: back arrow, title + status, "Ver na loja" and the preview toggle. */
export function EditorHeader({ back, backLabel, title, subtitle, badge, liveUrl, preview, onPreview }: {
  back: string; backLabel: string; title: string; subtitle?: React.ReactNode; badge?: React.ReactNode;
  liveUrl?: string | null; preview: boolean; onPreview: () => void;
}) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:mb-6 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <Link href={back} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-gray-200 bg-white text-gray-700 shadow-sm transition hover:bg-gray-50" aria-label={backLabel} title={backLabel}>
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-2.5">
            <h1 className="line-clamp-2 break-words text-xl font-semibold tracking-tight text-gray-900 sm:text-2xl">{title}</h1>
            {badge}
          </div>
          {subtitle && <p className="mt-0.5 truncate text-sm text-gray-500">{subtitle}</p>}
        </div>
      </div>
      <div className="flex items-center gap-2">
        {liveUrl && (
          <a href={liveUrl} target="_blank" rel="noreferrer"
            className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-4 text-sm font-medium text-gray-800 shadow-sm transition hover:bg-gray-50 sm:flex-none">
            <ExternalLink className="h-4 w-4" /> Ver na loja
          </a>
        )}
        <button type="button" onClick={onPreview} aria-pressed={preview}
          className={cx('inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold shadow-sm transition sm:flex-none',
            preview ? 'bg-gray-900 text-white hover:bg-gray-800' : 'border border-[#7a2e3f]/40 bg-[#dcaeb5]/25 text-[#5a1f2d] hover:bg-[#dcaeb5]/40')}>
          <Smartphone className="h-4 w-4" /> {preview ? 'Fechar prévia' : 'Ver prévia'}
        </button>
      </div>
    </div>
  );
}

/** A card with a title, an optional helper sentence and an optional action on the right. */
export function Section({ title, help, action, children, className, padded = true }: {
  title: React.ReactNode; help?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; className?: string; padded?: boolean;
}) {
  return (
    <section className={cx('min-w-0 rounded-2xl border border-gray-200/80 bg-white shadow-[0_1px_2px_rgba(16,24,40,.05)]', className)}>
      <div className={cx('flex items-start justify-between gap-3', padded ? 'px-4 pt-4 sm:px-5 sm:pt-5' : 'px-4 pt-4 sm:px-5 sm:pt-5')}>
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-gray-900">{title}</h2>
          {help && <p className="mt-0.5 text-[13px] leading-snug text-gray-500">{help}</p>}
        </div>
        {action}
      </div>
      <div className={padded ? 'px-4 pb-4 pt-3.5 sm:px-5 sm:pb-5' : 'pt-3.5'}>{children}</div>
    </section>
  );
}

/** Label + field + helper text, with big readable labels. */
export function FormField({ label, help, error, children, htmlFor, extra }: {
  label: React.ReactNode; help?: React.ReactNode; error?: React.ReactNode; children: React.ReactNode; htmlFor?: string; extra?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={htmlFor} className="text-sm font-medium text-gray-800">{label}</label>
        {extra && <span className="text-xs">{extra}</span>}
      </div>
      {children}
      {error ? <p className="text-[13px] font-medium text-red-600">{error}</p> : help && <p className="text-[13px] leading-snug text-gray-500">{help}</p>}
    </div>
  );
}
