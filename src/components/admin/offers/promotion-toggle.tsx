'use client';
import { useOptimistic, startTransition } from 'react';
import { togglePromotionAction } from '@/lib/admin/actions/offers';
import { Switch, useRunAction } from '../ui/controls';

export function PromotionToggle({ id, on, name }: { id: number; on: boolean; name: string }) {
  const [v, setV] = useOptimistic(on);
  const { run, pending } = useRunAction();
  return <Switch checked={v} disabled={pending} aria-label={`Ligar ou desligar ${name}`} onChange={x => { startTransition(() => setV(x)); run(() => togglePromotionAction(id, x)); }} />;
}
