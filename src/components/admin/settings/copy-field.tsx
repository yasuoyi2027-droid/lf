'use client';
import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { Button } from '../ui/controls';
import { useToast } from '../ui/feedback';

export function CopyField({ value }: { value: string }) {
  const [done, setDone] = useState(false);
  const toast = useToast();
  return (
    <div className="flex items-stretch gap-2">
      <code className="min-w-0 flex-1 truncate rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 font-mono text-xs leading-6 text-gray-700" title={value}>{value}</code>
      <Button size="sm" className="!h-auto shrink-0" onClick={async () => {
        try { await navigator.clipboard.writeText(value); setDone(true); setTimeout(() => setDone(false), 1500); } catch { toast.error('Não foi possível copiar. Selecione o texto e copie.'); }
      }}>{done ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {done ? 'Copiado' : 'Copiar'}</Button>
    </div>
  );
}
