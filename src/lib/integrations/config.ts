import 'server-only';
import { cache } from 'react';
import { getIntegration } from '@/lib/integrations';
import { INTEGRATION_FIELDS, type IntegrationDef } from './catalog';

export type LoadedIntegration = {
  /** field values: admin (decrypted) first, env var fallback */
  values: Record<string, string>;
  /** enabled and every required field present */
  configured: boolean;
  /** saved in the admin but switched off */
  disabled: boolean;
  source: 'admin' | 'env' | 'none';
};

/** Reads one integration's credentials (once per request). Never send `values` to the browser. */
export const loadIntegration = cache(async (id: IntegrationDef['id']): Promise<LoadedIntegration> => {
  const def = INTEGRATION_FIELDS[id];
  const it = await getIntegration(id);
  const values: Record<string, string> = {};
  let fromAdmin = false;
  for (const f of def.fields) {
    const saved = it.config as Record<string, string | undefined>;
    const admin = saved[f.key] || f.aliases?.map(a => saved[a]).find(Boolean);
    const v = admin || (f.env ? process.env[f.env] : undefined);
    if (admin) fromAdmin = true;
    if (v != null && String(v).trim() !== '') values[f.key] = String(v).trim();
  }
  const disabled = it.updatedAt != null && !it.enabled;
  const configured = !disabled && def.fields.filter(f => f.required).every(f => !!values[f.key]);
  return { values, configured, disabled, source: fromAdmin ? 'admin' : Object.keys(values).length ? 'env' : 'none' };
});

export const isTrue = (v: string | undefined) => v === 'true' || v === '1' || v === 'on';
