'use client';
import { useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, Check, ChevronDown, Rocket } from 'lucide-react';
import { hideLaunchAction } from '@/lib/admin/actions/dashboard';
import type { LaunchStep } from '@/lib/admin/queries/launch';
import { btn, cx } from '../ui/basic';
import { Button, useRunAction } from '../ui/controls';

export function LaunchChecklist({ steps }: { steps: LaunchStep[] }) {
  const must = steps.filter(s => !s.optional);
  const done = must.filter(s => s.done).length;
  const ready = done === must.length;
  const [open, setOpen] = useState(true);
  const { run, pending } = useRunAction();
  const next = steps.find(s => !s.done);
  return (
    <section className="mb-4 overflow-hidden rounded-xl border border-[#dcaeb5]/60 bg-white shadow-[0_1px_3px_rgba(16,24,40,.05)]">
      <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} className="flex w-full items-center gap-3 bg-gradient-to-r from-[#dcaeb5]/25 to-white px-4 py-3.5 text-left sm:px-5">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-[#66253a] ring-1 ring-[#dcaeb5]/60"><Rocket className="h-5 w-5" /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-gray-900">{ready ? 'Tudo pronto para vender!' : 'O que falta para começar a vender'}</span>
          <span className="mt-1.5 flex items-center gap-2.5">
            <span className="h-1.5 w-full max-w-52 overflow-hidden rounded-full bg-gray-200"><motion.span className="block h-full rounded-full bg-[#7a2e3f]" initial={{ width: 0 }} animate={{ width: `${(done / must.length) * 100}%` }} transition={{ duration: 0.6, ease: 'easeOut' }} /></span>
            <span className="shrink-0 text-xs tabular-nums text-gray-600">{done} de {must.length}</span>
          </span>
        </span>
        <ChevronDown className={cx('h-4 w-4 shrink-0 text-gray-500 transition', open && 'rotate-180')} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} transition={{ duration: 0.2 }} className="overflow-hidden">
            <ul className="divide-y divide-gray-100 border-t border-gray-100">
              {steps.map(s => (
                <li key={s.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                  <span className={cx('grid h-6 w-6 shrink-0 place-items-center rounded-full border', s.done ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-dashed border-gray-400')}>{s.done && <Check className="h-3.5 w-3.5" strokeWidth={3} />}</span>
                  <div className="min-w-0 flex-1">
                    <p className={cx('text-[13px] font-medium', s.done ? 'text-gray-500' : 'text-gray-900')}>{s.title}{s.optional && <span className="ml-1.5 text-xs font-normal text-gray-500">(opcional)</span>}</p>
                    {!s.done && <p className="text-xs leading-relaxed text-gray-500">{s.text}</p>}
                  </div>
                  {!s.done && <Link href={s.href} target={s.href === '/' ? '_blank' : undefined} className={btn(s.id === next?.id ? 'primary' : 'secondary', 'sm')}>{s.cta} <ArrowRight className="h-3.5 w-3.5" /></Link>}
                </li>
              ))}
            </ul>
            {ready && <div className="flex justify-end border-t border-gray-100 px-4 py-3"><Button size="sm" loading={pending} onClick={() => run(() => hideLaunchAction(), { success: 'Lista escondida. Boas vendas!' })}>Esconder esta lista</Button></div>}
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
