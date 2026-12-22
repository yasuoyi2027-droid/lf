import { cronAuthorized, unauthorized } from '@/lib/checkout/cron-auth';
import { expireStaleOrders } from '@/lib/checkout/create-order';

// Cancels unpaid orders after the payment window and releases their stock.
export const maxDuration = 60;
export async function GET(req: Request) {
  if (!cronAuthorized(req)) return unauthorized();
  return Response.json(await expireStaleOrders());
}
