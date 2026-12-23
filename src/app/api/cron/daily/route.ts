import { cleanError, queueAlert } from '@/lib/alerts';
import { cronAuthorized, unauthorized } from '@/lib/checkout/cron-auth';
import { expireStaleOrders, sendReviewReminders } from '@/lib/checkout/create-order';
import { syncTracking } from '@/lib/shipping';
import { notifyBackInStock } from '@/lib/stock-alerts';
import { sendCartReminders } from '@/lib/carts';
import { runRetention } from '@/lib/privacy';

// Stock sync, back-in-stock and cart reminders also run in the background during the day (checkout traffic, admin saves).
// Single daily job (Vercel Hobby only runs crons once a day): expiry + review reminders + tracking sync + data retention.
// Expiry also runs opportunistically after every checkout, so stock is not held for a whole day.
export const maxDuration = 60;
export async function GET(req: Request) {
  if (!cronAuthorized(req)) return unauthorized();
  const run = async <T,>(fn: () => Promise<T>) => { try { return await fn(); } catch (e) { queueAlert({ title: '🟠 A rotina diária da loja falhou', lines: [cleanError(e)], key: 'cron' }); return { error: e instanceof Error ? e.message : String(e) }; } };
  return Response.json({
    expire: await run(() => expireStaleOrders(500)),
    backInStock: await run(() => notifyBackInStock()),
    carts: await run(() => sendCartReminders()),
    tracking: await run(() => syncTracking()),
    reviews: await run(() => sendReviewReminders()),
    retention: await run(() => runRetention()),
  });
}
