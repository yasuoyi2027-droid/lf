'use client';
/** Tells the store that a page broke for this customer. Old files after an update of the store fix themselves on reload. */
export function reportError(error: unknown) {
  const msg = error instanceof Error ? `${error.name} ${error.message}` : String(error);
  if (/ChunkLoad|Loading chunk|dynamically imported module|Failed to fetch|Load failed/i.test(msg)) return;
  const p = location.pathname;
  const page = p.startsWith('/checkout') || p.startsWith('/voltar') || p.startsWith('/carrinho') ? 'checkout' : p.startsWith('/pedido') ? 'pedido' : p.startsWith('/produtos/') ? 'produto' : 'loja';
  fetch('/api/store/erro/', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ page }), keepalive: true }).catch(() => {});
}
