import 'server-only';
import { getIntegration, maskSecret } from '@/lib/integrations';
import { INTEGRATION_FIELDS } from '@/lib/integrations/catalog';
import { loadTrackingConfig } from '@/lib/tracking/config';
import { readDeliveries } from '@/lib/tracking/log';
import type { Delivery, Platform, TrackingOptions } from '@/lib/tracking/types';

/** What the marketing screen needs, per platform. Never contains a secret (only masks). */
export type PlatformView = {
  id: Platform;
  enabled: boolean;
  saved: boolean;
  updatedAt: string | null;
  pixel: boolean;
  api: boolean;
  apiError: string | null;
  testCode: boolean;
  fields: Record<string, { set: boolean; value: string; masked: string; fromEnv: boolean }>;
  deliveries: Delivery[];
};

export async function getMarketingView(): Promise<{ platforms: PlatformView[]; options: TrackingOptions }> {
  const cfg = await loadTrackingConfig(); // also migrates the old settings.tracking pixel ids
  const log = await readDeliveries();
  const platforms = await Promise.all((['meta', 'tiktok', 'google'] as Platform[]).map(async id => {
    const def = INTEGRATION_FIELDS[id];
    const it = await getIntegration(id);
    const saved = it.config as Record<string, string | undefined>;
    const fields: PlatformView['fields'] = {};
    for (const f of def.fields) {
      const panel = saved[f.key];
      const env = f.env ? process.env[f.env] : undefined;
      const v = panel || env || '';
      fields[f.key] = { set: !!v, fromEnv: !panel && !!env, value: f.secret ? '' : v, masked: f.secret ? maskSecret(v) : '' };
    }
    const enabled = it.updatedAt ? it.enabled : true;
    const deliveries = log[id] ?? [];
    const lastReal = deliveries.find(d => !d.test) ?? deliveries[0];
    const pixel = id === 'meta' ? !!cfg.meta : id === 'tiktok' ? !!cfg.tiktok : !!cfg.google;
    const secret = id === 'google' ? fields.apiSecret?.set : fields.accessToken?.set;
    const api = pixel && !!secret && !(lastReal && !lastReal.ok);
    return {
      id, enabled, saved: !!it.updatedAt, updatedAt: it.updatedAt, pixel, api, apiError: lastReal && !lastReal.ok ? lastReal.message : null,
      testCode: !!fields.testEventCode?.set, fields, deliveries: deliveries.slice(0, 50),
    } satisfies PlatformView;
  }));
  return { platforms, options: cfg.options };
}
