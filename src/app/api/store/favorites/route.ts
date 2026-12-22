import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, schema } from '@/lib/db';
import { currentCustomer } from '@/lib/customer-auth';
import { rateLimit, ipKey } from '@/lib/rate-limit';

const Body = z.object({ ids: z.array(z.number().int().positive().max(2 ** 31 - 1)).max(100), merge: z.boolean().default(false) });

// Saves the favorites in the account. Without login nothing is stored on the server.
export async function POST(req: Request) {
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: 'invalid' }, { status: 400 });
  if (!(await rateLimit(`fav:${await ipKey()}`, 120, 600))) return Response.json({ error: 'rate' }, { status: 429 });
  const c = await currentCustomer();
  if (!c) return Response.json({ ids: null });
  const ids = [...new Set([...body.data.ids, ...(body.data.merge ? c.favoriteIds : [])])].slice(0, 100);
  await db.update(schema.customers).set({ favoriteIds: ids }).where(eq(schema.customers.id, c.id));
  return Response.json({ ids });
}
