import { suggest } from '@/lib/catalog';

// Instant search suggestions for the header search box: GET /api/store/search/?q=
export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get('q') ?? '').trim().slice(0, 80);
  if (q.length < 2) return Response.json({ items: [], total: 0 });
  const data = await suggest(q);
  return Response.json(data, { headers: { 'Cache-Control': 'public, max-age=30, stale-while-revalidate=120' } });
}
