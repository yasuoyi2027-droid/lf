import 'server-only';
import { PaymentError } from './types';

/** JSON fetch for gateway APIs: timeout, no cache, PaymentError with the HTTP status on failure. */
export async function gatewayFetch<T>(label: string, url: string, init: { method?: string; headers?: Record<string, string>; body?: unknown; timeoutMs?: number } = {}): Promise<T> {
  const res = await fetch(url, {
    method: init.method ?? (init.body !== undefined ? 'POST' : 'GET'),
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...init.headers },
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    signal: AbortSignal.timeout(init.timeoutMs ?? 20_000),
    cache: 'no-store',
  });
  const text = await res.text();
  let json: unknown = null;
  try { json = text ? JSON.parse(text) : null; } catch { json = null; }
  if (!res.ok) {
    const j = json as Record<string, unknown> | null;
    if (init.body !== undefined) console.error(`[${label}] HTTP ${res.status}:`, hide(text).slice(0, 500));
    const first = (k: string) => (Array.isArray(j?.[k]) ? (j![k] as Record<string, unknown>[])[0] : undefined);
    const detail = (first('cause')?.description as string) || (first('errors')?.description as string) || (first('error_messages')?.description as string)
      || (j?.message as string) || '';
    throw new PaymentError(`${label}: ${[hide(detail), `(${['HTTP ' + res.status, ...errorCodes(j)].join(', ')})`].filter(Boolean).join(' ')}`, undefined, res.status);
  }
  return json as T;
}

/** Gateways may repeat what the customer typed in the error: no e-mail or long number (CPF, phone) goes to the log. */
const hide = (s: string) => s.replace(/\S+@\S+/g, '***').replace(/\d[\d.\-/ ]{7,}\d/g, '***');

/** Short technical hints from an error answer (code, reason, request number). */
function errorCodes(j: Record<string, unknown> | null): string[] {
  const at = [j, j?.error, j?.data].filter((x): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x));
  const keys = ['code', 'errorCode', 'error', 'type', 'reason', 'details', 'detail', 'refusedReason', 'requestId'];
  const found = at.flatMap(o => keys.map(k => o[k])).filter((v): v is string | number => (typeof v === 'string' && !!v) || typeof v === 'number');
  return [...new Set(found.map(v => hide(String(v)).slice(0, 120)))].slice(0, 4);
}

/**
 * Sends a new charge with everything; when the gateway refuses the data (400/422: nothing was created), sends once more with
 * only the required fields. The note tells, in the order history, whether an optional field was the problem.
 */
export async function fullThenRequired<T>(send: (onlyRequired: boolean) => Promise<T>): Promise<{ r: T; note?: string }> {
  try { return { r: await send(false) }; } catch (e) {
    if (!(e instanceof PaymentError) || (e.status !== 400 && e.status !== 422)) throw e;
    const why = e.message;
    try { return { r: await send(true), note: `saiu só com os dados obrigatórios; com endereço e itens foi recusado: ${why}` }; }
    catch (e2) {
      if (e2 instanceof PaymentError) throw new PaymentError(`${e2.message}. Recusou também só com os dados obrigatórios (nome, e-mail, telefone, CPF e valor)`, e2.publicMessage, e2.status);
      throw e2;
    }
  }
}

/** Brasília-time ISO string with explicit offset ("2026-12-17T10:30:00.000-03:00"). */
export const brtIso = (d: Date) => new Date(d.getTime() - 3 * 3600_000).toISOString().replace('Z', '-03:00');
/** YYYY-MM-DD in Brasília. */
export const brtDate = (d: Date) => new Date(d.getTime() - 3 * 3600_000).toISOString().slice(0, 10);

/** Downloads a QR code PNG and returns base64 (the order page/email expect base64). Null on failure. */
export async function pngToBase64(url: string | undefined | null): Promise<string | undefined> {
  if (!url) return undefined;
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(8000), cache: 'no-store' });
    if (!r.ok) return undefined;
    return Buffer.from(await r.arrayBuffer()).toString('base64');
  } catch { return undefined; }
}

export const splitPhone = (digits: string) => ({ area: digits.slice(0, 2), number: digits.slice(2) });

/** pt-BR message for a failed "Testar conexão" (wrong credential, network, timeout, other HTTP errors). */
export function testFailure(name: string, e: unknown): string {
  const status = (e as { status?: number } | null)?.status;
  const msg = e instanceof Error ? e.message : String(e);
  if (status === 401 || status === 403) return `${name} recusou a credencial. Copie de novo no painel e cole sem espaços.`;
  if (e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError')) return `${name} não respondeu a tempo. Tente de novo em instantes.`;
  if (/fetch failed|ENOTFOUND|ECONNREFUSED|ECONNRESET|EAI_AGAIN|network/i.test(msg)) return `${name} não respondeu (sem conexão). Tente de novo em instantes.`;
  if (status === 404) return `${name} não encontrou o recurso pedido (HTTP 404). Confira a URL da API e as credenciais.`;
  if (status && status >= 500) return `${name} está com instabilidade (HTTP ${status}). Tente de novo mais tarde.`;
  if (status) return `${name} recusou o pedido (HTTP ${status}). Confira as credenciais.`;
  return `${name}: ${msg}`;
}
