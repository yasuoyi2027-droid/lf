import 'server-only';
import { blobConnected } from './storage';
import { eq, inArray } from 'drizzle-orm';
import { headers } from 'next/headers';
import { db, schema } from '@/lib/db';
import { getIntegration, listSavedIntegrations, maskSecret, saveIntegration } from '@/lib/integrations';
import { telegram } from '@/lib/alerts';
import { GATEWAYS, isGatewayId, listGateways } from '@/lib/payments';
import { testTracking } from '@/lib/tracking/test';
import { INTEGRATIONS, integrationDef, type IntegrationDef, type IntegrationView, type PayMethod, type PaymentRouting } from './integrations-catalog';

/* ---- small store for admin-only settings (keys prefixed 'admin.') ---- */

export async function readAdminSetting<T>(key: `admin.${string}`, fallback: T): Promise<T> {
  const [row] = await db.select().from(schema.settings).where(eq(schema.settings.key, key));
  return row ? (row.value as T) : fallback;
}
export async function writeAdminSetting(key: `admin.${string}`, value: unknown) {
  await db.insert(schema.settings).values({ key, value }).onConflictDoUpdate({ target: schema.settings.key, set: { value, updatedAt: new Date() } });
}

type TestLog = Record<string, { ok: boolean | null; message: string; at: string }>;
export const TESTS_KEY = 'admin.integrations.tests' as const;
export const ROUTING_KEY = 'admin.payments.routing' as const;

/** Merged config: panel value wins, environment variable is the fallback. */
export async function resolvedConfig(def: IntegrationDef) {
  const saved = await getIntegration(def.id);
  const cfg = saved.config as Record<string, string>;
  const out: Record<string, { value: string; fromEnv: boolean }> = {};
  for (const f of def.fields) {
    const panel = cfg[f.key] || f.aliases?.map(a => cfg[a]).find(Boolean);
    const env = f.env ? process.env[f.env] : undefined;
    out[f.key] = panel ? { value: panel, fromEnv: false } : env ? { value: env, fromEnv: true } : { value: '', fromEnv: false };
  }
  return { saved, values: out };
}

export const isConfigured = (def: IntegrationDef, values: Record<string, { value: string }>) =>
  (def.id === 'blob' && blobConnected()) || def.fields.filter(f => f.required).every(f => !!values[f.key]?.value);

export async function getIntegrationViews(): Promise<IntegrationView[]> {
  const [savedList, tests, gateways] = await Promise.all([listSavedIntegrations(), readAdminSetting<TestLog>(TESTS_KEY, {}), listGateways().catch(() => [])]);
  const savedIds = new Set(savedList.map(s => s.id));
  return Promise.all(INTEGRATIONS.map(async def => {
    const { saved, values } = await resolvedConfig(def);
    const configured = isConfigured(def, values);
    const viaEnv = configured && def.fields.filter(f => f.required).every(f => values[f.key]?.fromEnv || (def.id === 'blob' && !values[f.key]?.value));
    // Integrations only configured through Vercel env vars (never saved in the panel) count as on.
    const enabled = savedIds.has(def.id) ? saved.enabled : viaEnv;
    const lastTest = tests[def.id] ?? null;
    const status = !configured ? 'not_configured' : !enabled ? 'off' : lastTest && lastTest.ok === false ? 'error' : 'connected';
    const fields: IntegrationView['fields'] = {};
    for (const f of def.fields) {
      const v = values[f.key]!;
      fields[f.key] = { set: !!v.value, fromEnv: v.fromEnv, value: f.secret ? '' : v.value, masked: f.secret ? maskSecret(v.value) : '' };
    }
    const gw = gateways.find(g => g.id === def.id);
    return {
      id: def.id, enabled, status, viaEnv, updatedAt: saved.updatedAt, fields, lastTest,
      ...(gw ? { methods: gw.methods as PayMethod[], notes: gw.notes.filter(n => !/Desativado no painel/.test(n)), webhookUrl: gw.webhookUrl } : {}),
    } satisfies IntegrationView;
  }));
}

/** Saved routing + what the checkout actually uses now (resolveGateway via listGateways). */
export async function getPaymentRouting(): Promise<{ saved: Partial<PaymentRouting>; effective: Partial<PaymentRouting> }> {
  const [saved, gateways] = await Promise.all([readAdminSetting<Partial<PaymentRouting>>(ROUTING_KEY, {}), listGateways().catch(() => [])]);
  const effective: Partial<PaymentRouting> = {};
  for (const g of gateways) for (const m of g.routedMethods) effective[m as PayMethod] = g.id;
  return { saved, effective };
}

export async function siteOrigin(): Promise<string> {
  const env = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, '');
  if (env) return env;
  const h = await headers();
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost:3000';
  const proto = h.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https');
  return `${proto}://${host}`;
}

/* ---- connection tests (read-only calls; never create anything) ---- */

async function call(url: string, init: RequestInit = {}) {
  const ctrl = AbortSignal.timeout(10_000);
  return fetch(url, { ...init, signal: ctrl, cache: 'no-store' });
}

type TestResult = { ok: boolean | null; message: string };

export async function testIntegration(id: string): Promise<TestResult> {
  const def = integrationDef(id);
  if (!def) return { ok: false, message: 'Integração desconhecida.' };
  const { values } = await resolvedConfig(def);
  if (!isConfigured(def, values)) return { ok: false, message: 'Preencha os campos obrigatórios antes de testar.' };
  const v = (k: string) => values[k]?.value ?? '';
  let r: TestResult;
  try {
    r = await runTest(id, v);
  } catch (e) {
    const timeout = e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError');
    r = { ok: false, message: timeout ? 'O serviço demorou demais para responder. Tente de novo em instantes.' : 'Não foi possível conectar ao serviço. Verifique sua internet e tente de novo.' };
  }
  const log = await readAdminSetting<TestLog>(TESTS_KEY, {});
  log[id] = { ...r, at: new Date().toISOString() };
  await writeAdminSetting(TESTS_KEY, log);
  return r;
}

async function runTest(id: string, v: (k: string) => string): Promise<TestResult> {
  if (isGatewayId(id) && id !== 'simulated') {
    const r = await GATEWAYS[id].test();
    if (r.ok) return r;
    const name = GATEWAYS[id].name;
    if (/unauthori[sz]ed|forbidden|invalid.*(token|key|credential)|\b40[13]\b/i.test(r.message)) return { ok: false, message: `${name} recusou as chaves. Copie de novo no painel do ${name}, sem espaços.` };
    if (/fetch failed|timeout|ENOTFOUND|ECONN/i.test(r.message)) return { ok: false, message: `Não foi possível falar com ${name} agora. Tente de novo em instantes.` };
    return { ok: false, message: /^[A-Z][\w ]+ \/|Error/.test(r.message) ? `${name} respondeu com erro. Confira as chaves. (${r.message.slice(0, 140)})` : r.message };
  }
  switch (id) {
    case 'melhorenvio': {
      const base = 'https://melhorenvio.com.br';
      const res = await call(`${base}/api/v2/me`, { headers: { Accept: 'application/json', Authorization: `Bearer ${v('token')}`, 'User-Agent': `Loja (${v('contactEmail') || 'contato@loja.com'})` } });
      if (res.status === 401 || res.status === 403) return { ok: false, message: 'O Melhor Envio recusou o token. Gere um novo e confira se marcou as permissões.' };
      if (!res.ok) return { ok: false, message: `O Melhor Envio respondeu com erro (${res.status}).` };
      const me = (await res.json()) as { firstname?: string; email?: string };
      let balance = '';
      try {
        const b = await call(`${base}/api/v2/me/balance`, { headers: { Accept: 'application/json', Authorization: `Bearer ${v('token')}`, 'User-Agent': 'Loja' } });
        if (b.ok) { const j = (await b.json()) as { balance?: number }; if (typeof j.balance === 'number') balance = ` Saldo: R$ ${j.balance.toFixed(2).replace('.', ',')}.`; }
      } catch { /* balance is optional */ }
      return { ok: true, message: `Conectado${me.firstname ? ` como ${me.firstname}` : ''}.${balance}` };
    }
    case 'resend': {
      const res = await call('https://api.resend.com/domains', { headers: { Authorization: `Bearer ${v('apiKey')}` } });
      if (res.ok) {
        const j = (await res.json()) as { data?: { name: string; status: string; capabilities?: { sending?: string } }[] };
        const ok = (j.data ?? []).filter(d => d.status === 'verified' || (d.status === 'partially_verified' && d.capabilities?.sending !== 'disabled')).map(d => d.name);
        return ok.length ? { ok: true, message: `Conectado. Domínio verificado: ${ok.join(', ')}.` } : { ok: true, message: 'Chave válida, mas nenhum domínio verificado ainda. Sem isso os e-mails não saem.' };
      }
      const body = (await res.json().catch(() => ({}))) as { name?: string };
      if (body.name === 'restricted_api_key') return { ok: true, message: 'Chave válida (permissão só de envio).' };
      return { ok: false, message: 'O Resend recusou a API Key. Crie uma nova em API Keys.' };
    }
    case 'telegram': {
      type Chat = { id: number; type: string; first_name?: string; title?: string };
      const me = await telegram<{ username: string }>(v('botToken'), 'getMe');
      if (!me.ok || !me.result) return { ok: false, message: 'O Telegram não reconheceu esse token. Copie de novo a mensagem do BotFather.' };
      const hello = `Abra t.me/${me.result.username} no seu Telegram, mande "oi" e clique em Testar conexão.`;
      let chat = v('chatId'), who = '';
      if (!chat) {
        // whoever wrote to the bot last, only when the owner clicks here
        const up = await telegram<{ message?: { chat: Chat } }[]>(v('botToken'), 'getUpdates', { limit: 100, allowed_updates: ['message'] });
        const c = up.result?.filter(u => u.message).at(-1)?.message?.chat;
        if (!c) return { ok: false, message: `Token certo! Falta só uma coisa: ${hello}` };
        chat = String(c.id); who = c.title ?? c.first_name ?? '';
      }
      const r = await telegram(v('botToken'), 'sendMessage', { chat_id: chat, text: '✅ Pronto! Os avisos da loja chegam aqui: Pix que não foi gerado, erro na loja e tentativa de entrar no painel.' });
      if (!r.ok) return { ok: false, message: `O bot não conseguiu falar com você. ${hello}` };
      if (!v('chatId')) await saveIntegration('telegram', { config: { chatId: chat } });
      return { ok: true, message: `Mensagem de teste enviada${who ? ` para ${who}. Não é você? Apague o número, mande "oi" do seu Telegram e salve` : ''}.` };
    }
    case 'blob': {
      const { list } = await import('@vercel/blob');
      try { await list({ ...(v('token') ? { token: v('token') } : {}), limit: 1 }); return { ok: true, message: 'Conectado ao Vercel Blob.' }; }
      catch { return { ok: false, message: 'A Vercel recusou o token do Blob.' }; }
    }
    case 'utmify': {
      // Empty body: a valid token gets a validation error (4xx other than 401/403) and nothing is created.
      const res = await call('https://api.utmify.com.br/api-credentials/orders', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-api-token': v('apiToken') }, body: '{}' });
      if (res.status === 401 || res.status === 403 || res.status === 404) return { ok: false, message: 'A UTMify recusou o token. Copie de novo em Credenciais de API.' };
      if (res.status >= 500) return { ok: false, message: `A UTMify está com instabilidade (${res.status}). Tente mais tarde.` };
      return { ok: true, message: 'Token aceito pela UTMify.' };
    }
    case 'meta': case 'tiktok': case 'google':
      return testTracking(id, 'check');
    default:
      return { ok: null, message: 'Credenciais salvas. O teste automático deste gateway ainda não está disponível: ele será validado no primeiro pagamento.' };
  }
}

export async function clearTestLog(ids: string[]) {
  const log = await readAdminSetting<TestLog>(TESTS_KEY, {});
  for (const id of ids) delete log[id];
  await writeAdminSetting(TESTS_KEY, log);
}

export async function deleteIntegration(id: string) {
  await db.delete(schema.settings).where(inArray(schema.settings.key, [`integration.${id}`]));
  await clearTestLog([id]);
}
