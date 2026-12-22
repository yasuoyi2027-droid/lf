'use client';
import { Boxes, CircleAlert, RefreshCw } from 'lucide-react';
import { syncNuvemshopAction } from '@/lib/admin/actions/integrations';
import { fmtRelative } from '@/lib/admin/format';
import { cx } from '../ui/basic';
import { Button, useRunAction } from '../ui/controls';

type State = { lastSyncAt?: string; lastOkAt?: string; lastError?: string | null; matched?: number; missing?: number };

/** Shared stock with Nuvemshop: when it last ran, what went wrong, and a button to run it now. */
export function NuvemshopStrip({ state }: { state: State }) {
  const { run, pending } = useRunAction();
  const bad = !!state.lastError;
  return (
    <div className={cx('mb-6 flex flex-wrap items-center gap-3 rounded-xl border p-4', bad ? 'border-red-200 bg-red-50' : 'border-gray-200 bg-white')}>
      <span className={cx('grid h-10 w-10 shrink-0 place-items-center rounded-xl', bad ? 'bg-white text-red-600' : 'bg-gray-100 text-gray-700')}>{bad ? <CircleAlert className="h-5 w-5" /> : <Boxes className="h-5 w-5" />}</span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-gray-900">Estoque ligado à Nuvemshop</p>
        <p className={cx('text-xs leading-relaxed', bad ? 'text-red-800' : 'text-gray-600')}>
          {bad ? state.lastError : state.lastOkAt ? `Atualizado ${fmtRelative(state.lastOkAt)}. ${state.matched ?? 0} variações ligadas${state.missing ? `, ${state.missing} não encontradas lá` : ''}.` : 'Ainda não atualizou nenhuma vez.'}
        </p>
      </div>
      <Button size="sm" loading={pending} onClick={() => run(() => syncNuvemshopAction())}>{!pending && <RefreshCw className="h-4 w-4" />} Atualizar agora</Button>
    </div>
  );
}
