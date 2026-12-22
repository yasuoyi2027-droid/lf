import { cronAuthorized, unauthorized } from '@/lib/checkout/cron-auth';
import { sendReviewReminders } from '@/lib/checkout/create-order';

// Review reminder emails for orders delivered REVIEW_REMINDER_DAYS ago.
export const maxDuration = 60;
export async function GET(req: Request) {
  if (!cronAuthorized(req)) return unauthorized();
  return Response.json(await sendReviewReminders());
}
