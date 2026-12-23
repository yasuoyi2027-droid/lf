'use client';
import { useEffect } from 'react';
import { reportError } from '@/components/store/report-error';

export default function CheckoutError({ error }: { error: unknown }) {
  useEffect(() => { console.error(error); reportError(error); }, [error]);
  return (
    <div className="mx-auto grid min-h-[50vh] max-w-md place-items-center px-5 text-center">
      <div>
        <h1 className="text-xl font-bold">Algo deu errado</h1>
        <p className="mt-2 text-sm text-muted">Suas peças continuam no carrinho. Toque abaixo para tentar de novo.</p>
        <button type="button" onClick={() => location.reload()} className="mt-6 inline-flex h-12 items-center rounded-full bg-primary-dark px-8 text-sm font-bold text-white">Tentar de novo</button>
      </div>
    </div>
  );
}
