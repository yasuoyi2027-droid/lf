import 'server-only';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireAdmin, requireOwner, type AdminUser } from '@/lib/auth';
import type { ActionResult } from './types';

export class UserError extends Error {}

/** Throws a message that is safe to show to the admin user. */
export function fail(message: string): never {
  throw new UserError(message);
}

/** Wraps calls into the order lifecycle / shipping libs: their errors are pt-BR messages meant for the admin. */
export async function lifecycle<T>(p: Promise<T>): Promise<T> {
  try {
    return await p;
  } catch (e) {
    if (e instanceof Error && e.message !== 'not implemented' && !pgError(e)) throw new UserError(e.message);
    throw e;
  }
}

const UNIQUE_MESSAGES: Record<string, string> = {
  products_handle_unique: 'Já existe um produto com esse endereço (handle). Escolha outro.',
  collections_handle_unique: 'Já existe uma coleção com esse endereço (handle). Escolha outro.',
  pages_handle_unique: 'Já existe uma página com esse endereço (handle). Escolha outro.',
  coupons_code_unique: 'Já existe um cupom com esse código.',
  admin_users_email_unique: 'Já existe um usuário com esse e-mail.',
};

type PgError = { code?: string; constraint_name?: string; constraint?: string; cause?: unknown };

function pgError(e: unknown): PgError | null {
  let cur: unknown = e;
  for (let i = 0; i < 4 && cur && typeof cur === 'object'; i++) {
    const c = cur as PgError;
    if (typeof c.code === 'string' && /^\d{5}$|^[0-9A-Z]{5}$/.test(c.code)) return c;
    cur = c.cause;
  }
  return null;
}

/** Turns any error into a friendly pt-BR message. */
export function friendlyError(e: unknown): string {
  if (e instanceof UserError) return e.message;
  if (e instanceof z.ZodError) {
    const issue = e.issues[0];
    if (!issue) return 'Dados inválidos.';
    // our schemas carry pt-BR messages; Zod's built-in ones are English ("Invalid input: expected…")
    if (/^(Invalid|Too (small|big)|Expected|Unrecognized|Required)\b/.test(issue.message)) return 'Confira os dados: algum campo está vazio ou com um valor inválido.';
    return issue.message;
  }
  const pg = pgError(e);
  if (pg?.code === '23505') {
    const name = pg.constraint_name ?? pg.constraint ?? '';
    return UNIQUE_MESSAGES[name] ?? 'Esse valor já está em uso. Escolha outro.';
  }
  if (pg?.code === '23503') return 'Este item está ligado a outros registros e não pode ser alterado assim.';
  if (e instanceof Error && e.message === 'not implemented') return 'Esta função ainda não está disponível (em desenvolvimento).';
  console.error('[admin action]', e);
  return 'Algo deu errado. Tente de novo.';
}

/**
 * Runs an admin mutation: checks the session (and role), runs `fn`, maps errors to friendly messages,
 * and revalidates every page (admin + storefront). Session check happens OUTSIDE the try
 * so the login redirect is not swallowed.
 */
export async function adminAction<T = undefined>(
  fn: (user: AdminUser) => Promise<T | void>,
  opts: { owner?: boolean; support?: boolean; message?: string; revalidate?: boolean } = {},
): Promise<ActionResult<T>> {
  const user = opts.owner ? await requireOwner() : await requireAdmin({ support: opts.support });
  try {
    const data = (await fn(user)) as T | undefined;
    // refreshes the admin page that called the action and the storefront (all pages are dynamic, so this is cheap)
    if (opts.revalidate !== false) revalidatePath('/', 'layout');
    return { ok: true, data, message: opts.message };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}
