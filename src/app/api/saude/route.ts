import { sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { queueAlert } from '@/lib/alerts';
import { resolveGateway } from '@/lib/payments';

// Address for an outside monitor (UptimeRobot): 200 = the store answers, the database answers and there is a gateway for the Pix.
export const dynamic = 'force-dynamic';
export async function GET() {
  let banco = false, pix = false;
  try { await db.execute(sql`select 1`); banco = true; pix = !!(await resolveGateway('pix')); } catch { /* reported below */ }
  if (banco && !pix) queueAlert({ title: '🔴 Ninguém consegue pagar com Pix', lines: ['Nenhum gateway de Pix está ligado.'], key: 'no-gateway', every: 1800, path: '/admin/integracoes/' });
  return Response.json({ ok: banco && pix, banco, pix }, { status: banco && pix ? 200 : 503, headers: { 'Cache-Control': 'no-store' } });
}
