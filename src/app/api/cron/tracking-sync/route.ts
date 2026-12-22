import { cronAuthorized, unauthorized } from '@/lib/checkout/cron-auth';
import { syncTracking } from '@/lib/shipping';

// Melhor Envio tracking -> marks orders shipped/delivered.
export const maxDuration = 60;
export async function GET(req: Request) {
  if (!cronAuthorized(req)) return unauthorized();
  return Response.json(await syncTracking());
}
