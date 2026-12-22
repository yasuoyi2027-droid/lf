import 'server-only';
import { isTrue, loadIntegration } from '@/lib/integrations/config';
import { apiOverride } from '@/lib/env';
// Minimal Melhor Envio API v2 client. Docs: https://docs.melhorenvio.com.br/
// Credentials from /admin > Integrações > Melhor Envio (env fallback MELHOR_ENVIO_TOKEN / _SANDBOX / _EMAIL_CONTATO).
// Sandbox on -> https://sandbox.melhorenvio.com.br, otherwise production.

export class MelhorEnvioError extends Error {
  constructor(message: string, public status?: number, public body?: unknown) { super(message); }
}

async function meConfig() {
  const c = await loadIntegration('melhorenvio');
  return {
    token: c.configured ? c.values.token : '',
    base: apiOverride(process.env.MELHOR_ENVIO_API_BASE, isTrue(c.values.sandbox) ? 'https://sandbox.melhorenvio.com.br' : 'https://melhorenvio.com.br'),
    contact: c.values.contactEmail || 'contato@loja.com.br',
  };
}
/** Token when Melhor Envio is configured and enabled, else ''. */
export const meToken = async () => (await meConfig()).token;

export async function meFetch<T>(path: string, init: { method?: string; body?: unknown; timeoutMs?: number } = {}): Promise<T> {
  const { token, base, contact } = await meConfig();
  if (!token) throw new MelhorEnvioError('Melhor Envio não configurado: cole o token em Admin > Integrações > Melhor Envio.');
  const res = await fetch(base + path, {
    method: init.method ?? (init.body ? 'POST' : 'GET'),
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      'User-Agent': `Loja (${contact})`, // required by Melhor Envio
    },
    body: init.body ? JSON.stringify(init.body) : undefined,
    signal: AbortSignal.timeout(init.timeoutMs ?? 10_000),
    cache: 'no-store',
  });
  const text = await res.text();
  let json: unknown = null;
  try { json = text ? JSON.parse(text) : null; } catch { json = text; }
  if (!res.ok) {
    const msg = typeof json === 'object' && json && 'message' in json ? String((json as { message: unknown }).message) : `HTTP ${res.status}`;
    throw new MelhorEnvioError(`Melhor Envio: ${msg}`, res.status, json);
  }
  return json as T;
}

export type MeQuote = {
  id: number; name: string; price?: string; custom_price?: string; delivery_time?: number; custom_delivery_time?: number;
  error?: string; company?: { id: number; name: string; picture?: string };
};

export type MeProduct = { id: string; width: number; height: number; length: number; weight: number; insurance_value: number; quantity: number };

export function meCalculate(fromCep: string, toCep: string, products: MeProduct[]) {
  return meFetch<MeQuote[]>('/api/v2/me/shipment/calculate', {
    body: { from: { postal_code: fromCep }, to: { postal_code: toCep }, products, options: { receipt: false, own_hand: false } },
    timeoutMs: 8000,
  });
}

export type MeTracking = Record<string, { id: string; protocol?: string; status: string; tracking: string | null; melhorenvio_tracking?: string | null; delivered_at?: string | null; posted_at?: string | null }>;

export const meTrackingUrl = (code: string) => `https://www.melhorrastreio.com.br/rastreio/${encodeURIComponent(code)}`;
