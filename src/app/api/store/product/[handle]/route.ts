import { getProductByHandle } from '@/lib/catalog';

// Quick view data (variants, images, options) loaded lazily when a card's COMPRAR / ESPIAR is clicked.
export async function GET(_: Request, ctx: { params: Promise<{ handle: string }> }) {
  const { handle } = await ctx.params;
  const p = await getProductByHandle(handle);
  if (!p) return Response.json({ error: 'not_found' }, { status: 404 });
  const { id, title, images, options, variants, sizeTable } = p;
  return Response.json({ id, handle: p.handle, title, images, options, variants, sizeTable }, { headers: { 'Cache-Control': 'no-store' } });
}
