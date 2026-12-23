'use client';
import Link from 'next/link';
import { useEffect } from 'react';
import { reportError } from '@/components/store/report-error';

export default function StoreError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => { console.error(error); reportError(error); }, [error]);
  return (
    <div className="nf">
      <div className="big" style={{ fontSize: 64 }}>Ops!</div>
      <h1>Algo deu errado</h1>
      <p>Tivemos um problema ao carregar esta página. Tente de novo em instantes.</p>
      <button className="btn-pill" onClick={() => retry()} style={{ maxWidth: 260, margin: '0 auto' }}>Tentar novamente</button>
      <p style={{ marginTop: 16 }}><Link href="/" style={{ color: 'var(--primary-dark)', fontWeight: 700, fontSize: 13 }}>Voltar ao início</Link></p>
    </div>
  );
}
