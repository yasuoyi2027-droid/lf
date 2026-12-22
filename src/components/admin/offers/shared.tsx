'use client';
// Pieces shared by the Ofertas screens: draft state with save bar, on/off header and the "as the customer sees it" box.
import { useState } from 'react';
import { Eye } from 'lucide-react';
import type { ActionResult } from '@/lib/admin/types';
import { Card, CardTitle, cx } from '../ui/basic';
import { Switch, useRunAction } from '../ui/controls';
import { SaveBar } from '../ui/save-bar';

export function useDraft<T>(initial: T, save: (v: T) => Promise<ActionResult<unknown>>) {
  const [v, setV] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const { run, pending } = useRunAction();
  const dirty = JSON.stringify(v) !== JSON.stringify(saved);
  const bar = <SaveBar dirty={dirty} saving={pending} onSave={() => run(() => save(v), { onSuccess: () => setSaved(v) })} onDiscard={() => setV(saved)} />;
  return { v, dirty, bar, set: (patch: Partial<T>) => setV(s => ({ ...s, ...patch })), setV };
}

/** Big on/off row at the top of a screen. */
export function PowerCard({ on, onChange, title, text }: { on: boolean; onChange: (v: boolean) => void; title: string; text: string }) {
  return (
    <Card className={cx('transition-colors', on && 'border-emerald-200 bg-emerald-50/50')}>
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[15px] font-semibold text-gray-900">{title}</p>
          <p className="mt-0.5 text-[13px] text-gray-600">{text}</p>
        </div>
        <Switch checked={on} onChange={onChange} label={<b className={on ? 'text-emerald-700' : 'text-gray-500'}>{on ? 'Ligado' : 'Desligado'}</b>} />
      </div>
    </Card>
  );
}

export function PreviewCard({ children, note, title = 'Como a cliente vê' }: { children: React.ReactNode; note?: React.ReactNode; title?: string }) {
  return (
    <Card className="lg:sticky lg:top-20">
      <CardTitle><span className="inline-flex items-center gap-1.5"><Eye className="h-4 w-4 text-gray-400" /> {title}</span></CardTitle>
      <div className="lf-preview rounded-xl bg-[#faf5f1] p-3 text-[#2e1218]">{children}</div>
      {note && <p className="mt-2.5 text-xs leading-relaxed text-gray-500">{note}</p>}
    </Card>
  );
}
