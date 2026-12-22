'use server';
import { z } from 'zod';
import { saveIntegration } from '@/lib/integrations';
import { syncNuvemshop } from '@/lib/integrations/nuvemshop';
import { logSecurity } from '@/lib/security-log';
import { adminAction, fail } from '../action';
import { integrationDef, type PayMethod } from '../integrations-catalog';
import { clearTestLog, deleteIntegration, getIntegrationViews, isConfigured, resolvedConfig, ROUTING_KEY, testIntegration, writeAdminSetting } from '../integrations';

const owner = { owner: true } as const;
const idSchema = z.string().regex(/^[a-z0-9]{2,30}$/);

function def(id: string) {
  const d = integrationDef(idSchema.parse(id));
  if (!d) fail('Integração desconhecida.');
  return d!;
}

/**
 * Saves the fields of one integration. Secret inputs left blank keep the stored value;
 * `clear` lists fields to erase. Saving tests the connection right after.
 */
export async function saveIntegrationAction(id: string, input: { values: Record<string, string>; clear?: string[]; enable?: boolean }) {
  return adminAction(async me => {
    const d = def(id);
    const data = z.object({ values: z.record(z.string(), z.string().max(2000)), clear: z.array(z.string()).max(20).default([]), enable: z.boolean().optional() }).parse(input);
    const patch: Record<string, string | undefined> = {};
    for (const f of d.fields) {
      const raw = data.values[f.key];
      if (data.clear.includes(f.key)) { patch[f.key] = ''; continue; }
      if (raw === undefined) continue;
      const val = f.type === 'boolean' ? (raw === 'true' ? 'true' : '') : raw.trim();
      if (f.secret && val === '') continue; // blank secret = unchanged
      if (f.type === 'email' && val && !z.string().email().safeParse(val).success) fail(`${f.label}: e-mail inválido.`);
      if (/\s/.test(val) && f.secret) fail(`${f.label}: tem espaço no meio. Copie de novo, sem espaços.`);
      patch[f.key] = val;
    }
    await saveIntegration(d.id, { config: patch, ...(data.enable !== undefined ? { enabled: data.enable } : {}) });
    await clearTestLog([d.id]);
    await logSecurity('keys', { userId: me.id, who: me.name, detail: d.name });
    const { values } = await resolvedConfig(d);
    if (!isConfigured(d, values)) return { saved: true, test: null };
    const test = await testIntegration(d.id);
    return { saved: true, test };
  }, { ...owner, message: '' });
}

export async function toggleIntegrationAction(id: string, enabled: boolean) {
  return adminAction(async me => {
    const d = def(id);
    if (enabled) {
      const { values } = await resolvedConfig(d);
      if (!isConfigured(d, values)) fail('Preencha as credenciais antes de ligar.');
    }
    await saveIntegration(d.id, { enabled: z.boolean().parse(enabled) });
    await logSecurity('keys', { userId: me.id, who: me.name, detail: `${d.name} ${enabled ? 'ligada' : 'desligada'}` });
  }, { ...owner, message: enabled ? 'Integração ligada.' : 'Integração desligada.' });
}

export async function testIntegrationAction(id: string) {
  return adminAction(async () => testIntegration(def(id).id), { ...owner, message: '' });
}

export async function removeIntegrationAction(id: string) {
  return adminAction(async me => { const d = def(id); await deleteIntegration(d.id); await logSecurity('keys', { userId: me.id, who: me.name, detail: `${d.name}: chaves apagadas` }); }, { ...owner, message: 'Credenciais apagadas do painel.' });
}

export async function savePaymentRoutingAction(input: Record<PayMethod, string>) {
  return adminAction(async me => {
    const r = z.object({ pix: z.string().max(30), credit_card: z.string().max(30), boleto: z.string().max(30) }).parse(input);
    const views = await getIntegrationViews();
    for (const [m, id] of Object.entries(r) as [PayMethod, string][]) {
      if (!id) continue;
      const d = integrationDef(id);
      const v = views.find(x => x.id === id);
      if (!d || d.category !== 'pagamentos') fail('Gateway inválido.');
      if (!(v?.methods ?? d!.methods ?? []).includes(m)) fail(`${d!.name} não aceita esse meio de pagamento com a configuração atual.`);
      if (!v || v.status === 'not_configured' || !v.enabled) fail(`${d!.name} não está configurado e ligado.`);
    }
    await writeAdminSetting(ROUTING_KEY, r);
    await logSecurity('payments', { userId: me.id, who: me.name, detail: 'Quem recebe cada pagamento' });
  }, { ...owner, message: 'Roteamento salvo! Os próximos pedidos já usam essa escolha.' });
}

/** "Atualizar agora": reads the stock of the Nuvemshop store. */
export async function syncNuvemshopAction() {
  const r = await adminAction(async () => {
    const x = await syncNuvemshop();
    if (!x.ok) fail(x.message);
    return x.message;
  }, owner);
  return r.ok ? { ...r, message: r.data } : r;
}
