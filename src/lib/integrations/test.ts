import 'server-only';
import { GATEWAYS } from '@/lib/payments';
import { meFetch } from '@/lib/shipping/melhorenvio';
import { INTEGRATION_FIELDS, type IntegrationDef } from './catalog';
import { isTrue, loadIntegration } from './config';
import { testFailure } from '@/lib/payments/http';
import { testNuvemshop } from './nuvemshop';
import { testTracking } from '@/lib/tracking/test';
import { apiOverride } from '@/lib/env';

/** "Testar conexão" for every checkout integration: a cheap authenticated read; never creates anything. */
export async function testIntegration(id: IntegrationDef['id']): Promise<{ ok: boolean; message: string }> {
  const def = INTEGRATION_FIELDS[id];
  if (!def) return { ok: false, message: 'Integração desconhecida.' };
  const c = await loadIntegration(id);
  if (c.disabled) return { ok: false, message: 'Integração desativada.' };
  if (!c.configured) return { ok: false, message: `Preencha: ${def.fields.filter(f => f.required && !c.values[f.key]).map(f => f.label).join(', ')}.` };
  try {
    switch (id) {
      case 'mercadopago': case 'appmax': case 'paradisepag': case 'atomicfypag': case 'ironpay': {
        const r = await GATEWAYS[id].test();
        return GATEWAYS[id].experimental && r.ok ? { ...r, message: `${r.message} (integração experimental: faça uma venda de teste antes de divulgar)` } : r;
      }
      case 'melhorenvio': {
        try {
          const me = await meFetch<{ firstname?: string; email?: string }>('/api/v2/me');
          return { ok: true, message: `Conectado ao Melhor Envio${me.firstname ? ` como ${me.firstname}` : ''}${isTrue(c.values.sandbox) ? ' (sandbox)' : ''}.` };
        } catch (e) {
          const status = (e as { status?: number }).status;
          if (status === 401 || status === 403) {
            return { ok: false, message: `O Melhor Envio recusou o token. Gere um novo em Melhor Envio > Configurações > Permissões de acesso${isTrue(c.values.sandbox) ? ' (no sandbox: o token do site normal não vale no sandbox)' : ' (se o token for do sandbox, ligue "Modo sandbox")'}.` };
          }
          return { ok: false, message: testFailure('Melhor Envio', e) };
        }
      }
      case 'resend': {
        const res = await fetch(`${apiOverride(process.env.RESEND_API_BASE, 'https://api.resend.com')}/domains`, { headers: { Authorization: `Bearer ${c.values.apiKey}` }, cache: 'no-store', signal: AbortSignal.timeout(10_000) });
        if (res.ok) {
          const j = (await res.json()) as { data?: { name: string; status: string }[] };
          const ok = (j.data ?? []).filter(d => d.status === 'verified').map(d => d.name);
          return ok.length ? { ok: true, message: `Conectado. Domínio verificado: ${ok.join(', ')}.` } : { ok: true, message: 'Chave válida, mas nenhum domínio verificado no Resend: os e-mails não saem até verificar.' };
        }
        const body = (await res.json().catch(() => ({}))) as { name?: string };
        if (body.name === 'restricted_api_key') return { ok: true, message: 'Chave válida (permissão só de envio).' };
        return { ok: false, message: 'O Resend recusou a API Key.' };
      }
      case 'meta': case 'tiktok': case 'google': {
        const r = await testTracking(id, 'check');
        return { ok: r.ok !== false, message: r.message };
      }
      case 'nuvemshop': return await testNuvemshop();
      case 'utmify':
        // UTMify has no read-only endpoint, and test orders (isTest) are accepted even with a wrong token.
        return { ok: true, message: 'Token salvo. A UTMify não tem como validar o token sem registrar uma venda: confira na UTMify depois do primeiro pedido (o histórico do pedido mostra cada envio).' };
    }
  } catch (e) {
    return { ok: false, message: testFailure(def.name, e) };
  }
}
