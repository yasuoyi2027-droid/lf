import type { Instrumentation } from 'next';

// Any error of the server that a page or route did not handle: the owner hears about it on Telegram (src/lib/alerts.ts).
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { cleanError, sendAlert } = await import('@/lib/alerts');
  const where = context.routePath.replace(/\/\([^)]+\)/g, '').replace(/\/(page|route)$/, '') || '/'; // the route, never the address (it can have a secret token)
  const place = where.startsWith('/admin') ? 'no painel' : /checkout|pedido|voltar|carrinho/.test(where) ? 'na finalização da compra' : 'na loja';
  await sendAlert({ title: `🔴 Erro ${place}`, lines: [`Página: ${where}`, `O que deu: ${cleanError(err)}`], key: `error:${where}`, every: 1800 });
};
