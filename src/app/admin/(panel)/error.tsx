'use client';
import { useEffect } from 'react';
import { RotateCcw, TriangleAlert } from 'lucide-react';
import { btn } from '@/components/admin/ui/basic';

export default function AdminError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.warn('[admin]', error.digest ?? error.message); }, [error]);
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center px-4 py-16 text-center sm:py-24">
      <span className="mb-5 grid h-16 w-16 place-items-center rounded-2xl bg-amber-50 text-amber-600 ring-1 ring-amber-200"><TriangleAlert className="h-7 w-7" /></span>
      <h1 className="text-xl font-semibold text-gray-900">Algo deu errado nesta tela</h1>
      <p className="mt-2 text-sm text-gray-500">Não foi culpa sua. Tente de novo; se continuar, recarregue a página.</p>
      <button onClick={reset} className={btn('primary') + ' mt-6'}><RotateCcw className="h-4 w-4" /> Tentar de novo</button>
    </div>
  );
}
