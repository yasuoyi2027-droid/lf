import { guardRoute } from '@/lib/admin/http';
import { onlineNow } from '@/lib/presence';

/** People online in the store and in the checkout (asked every 10 s by the panel). */
export async function GET(req: Request) {
  const user = await guardRoute(req);
  if (user instanceof Response) return user;
  return Response.json(await onlineNow(), { headers: { 'Cache-Control': 'no-store' } });
}
