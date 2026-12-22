import 'server-only';
import { getAdmin, type AdminUser } from '@/lib/auth';

/**
 * Route-handler guard. Returns the admin user or a 401/403 Response.
 * Mutating handlers (POST/PUT/PATCH/DELETE) must also pass `mutating: true` so the Origin header is checked (CSRF).
 */
export async function guardRoute(req: Request, opts: { owner?: boolean; mutating?: boolean; support?: boolean } = {}): Promise<AdminUser | Response> {
  if (opts.mutating && !sameOrigin(req)) return Response.json({ error: 'Origem inválida.' }, { status: 403 });
  const user = await getAdmin();
  if (!user) return Response.json({ error: 'Não autenticado.' }, { status: 401 });
  if ((opts.owner && user.role !== 'owner') || (user.role === 'support' && !opts.support)) return Response.json({ error: 'Sem permissão.' }, { status: 403 });
  return user;
}

/** Origin (or Referer) must match the Host the request was sent to. */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get('origin') ?? req.headers.get('referer');
  if (!origin) return false;
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host');
  try {
    return !!host && new URL(origin).host === host;
  } catch {
    return false;
  }
}
