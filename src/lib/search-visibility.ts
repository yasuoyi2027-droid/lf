import { eq } from 'drizzle-orm';
import { db, schema } from '@/lib/db';

// "Aparecer no Google" as seen by src/proxy.ts. Asked only when a search robot knocks, and kept for a minute per server.
const TTL = 60_000;
let last: { hidden: boolean; until: number } | null = null;

export async function hiddenFromSearch(now = Date.now()): Promise<boolean> {
  if (last && last.until > now) return last.hidden;
  try {
    const [r] = await db.select({ value: schema.settings.value }).from(schema.settings).where(eq(schema.settings.key, 'seo')).limit(1);
    // same default as SETTINGS_DEFAULTS.seo: hidden
    last = { hidden: (r?.value as { hideFromGoogle?: boolean } | undefined)?.hideFromGoogle ?? true, until: now + TTL };
    return last.hidden;
  } catch {
    return last?.hidden ?? true;
  }
}
