import { getCards } from '@/lib/catalog';

// Product cards by id, in the order asked ("Favoritos" and "Vistos por último" live in the browser).
export async function GET(req: Request) {
  const ids = [...new Set((new URL(req.url).searchParams.get('ids') ?? '').split(',').map(Number).filter(n => Number.isInteger(n) && n > 0 && n < 2 ** 31))].slice(0, 100);
  return Response.json({ items: ids.length ? await getCards(ids) : [] }, { headers: { 'Cache-Control': 'no-store' } });
}
