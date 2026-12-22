import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="nf">
      <div className="big">404</div>
      <h1>Página não encontrada</h1>
      <p>O link pode estar errado ou a página foi removida.</p>
      <Link className="btn-pill" href="/produtos/">Ver todos os produtos</Link>
      <p style={{ marginTop: 16 }}><Link href="/" style={{ color: 'var(--primary-dark)', fontWeight: 700, fontSize: 13 }}>Voltar ao início</Link></p>
    </div>
  );
}
