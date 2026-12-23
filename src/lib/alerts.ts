import 'server-only';
// Warnings to the owner on Telegram (Integrações > Telegram): Pix that was not made, errors of the store, e-mails refused and
// everything about access to the panel. Never throws, never blocks the page, never sends customer data (only order number and value).
import { after } from 'next/server';
import { loadIntegration } from '@/lib/integrations/config';
import { rateLimit } from '@/lib/rate-limit';
import { siteUrl } from '@/lib/checkout/site';

export type Alert = {
  title: string;
  lines?: (string | null | undefined | false)[];
  /** the same key is sent once per `every` seconds */
  key: string;
  every?: number;
  /** page of the panel to open */
  path?: string;
};

const HOUR = 3600;
/** also answers with the database down: last credentials this server saw, then the Vercel variables */
let last: { token: string; chat: string } | null = null;
const seen = new Map<string, number>();

async function target() {
  try {
    const c = await loadIntegration('telegram');
    last = c.configured && c.values.chatId ? { token: c.values.botToken, chat: c.values.chatId } : null;
    return last;
  } catch {
    const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_CHAT_ID: chat } = process.env;
    return last ?? (token && chat ? { token, chat } : null);
  }
}

async function allowed(key: string, every: number): Promise<boolean> {
  try {
    return (await rateLimit(`alert:${key}`.slice(0, 200), 1, every)) && (await rateLimit('alert:all', 40, HOUR)); // a flood says nothing new
  } catch {
    const now = Date.now(), prev = seen.get(key) ?? 0;
    if (now - prev < every * 1000) return false;
    seen.set(key, now);
    return true;
  }
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Error text without personal data: no e-mails, long numbers, links nor the values of a database query. */
export function cleanError(e: unknown): string {
  const raw = e instanceof Error ? (/^Failed query/i.test(e.message) ? `Banco de dados: ${e.cause instanceof Error ? e.cause.message : 'a consulta falhou'}` : e.message) : String(e);
  return raw.split('\n')[0].replace(/[^\s@]+@[^\s@]+/g, '[e-mail]').replace(/https?:\/\/\S+/g, '[link]').replace(/\d[\d.\-/ ]{7,}\d/g, '[número]').replace(/[A-Za-z0-9_-]{32,}/g, '[código]').slice(0, 220);
}

export async function telegram<T = unknown>(token: string, method: string, body: Record<string, unknown> = {}): Promise<{ ok: boolean; result?: T; description?: string; error_code?: number }> {
  const base = (process.env.VERCEL ? '' : process.env.TELEGRAM_API_BASE) || 'https://api.telegram.org'; // the override is only for tests on the computer
  const r = await fetch(`${base}/bot${token}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store', signal: AbortSignal.timeout(6_000) });
  return r.json();
}

export async function sendAlert(a: Alert): Promise<boolean> {
  try {
    const t = await target();
    if (!t || !(await allowed(a.key, a.every ?? HOUR))) return false;
    const when = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    const text = [`<b>${esc(a.title)}</b>`, ...(a.lines ?? []).filter((l): l is string => !!l).map(esc), a.path && `<a href="${esc(siteUrl(a.path))}">Abrir no painel</a>`, `<i>${when}</i>`].filter(Boolean).join('\n');
    const r = await telegram(t.token, 'sendMessage', { chat_id: t.chat, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true } });
    if (!r.ok) console.error('[telegram] recusou o aviso:', r.description);
    return r.ok;
  } catch (e) {
    console.error('[telegram] aviso não enviado:', e instanceof Error ? e.name : 'erro'); // never the message: it can carry the address with the token
    return false;
  }
}

/** Sends after the answer goes to the customer. */
export function queueAlert(a: Alert): void {
  const run = () => sendAlert(a).then(() => undefined);
  try { after(run); } catch { void run(); }
}
