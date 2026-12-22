import 'server-only';

export type HttpResult = { status: number; body: string; attempts: number; error?: string };

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

/**
 * fetch with timeout and retries (exponential backoff 0.5 s, 2 s) for network errors, 429 and 5xx.
 * 4xx are final (bad token, invalid payload). Never throws.
 */
export async function fetchWithRetry(url: string, init: RequestInit, opts: { attempts?: number; timeoutMs?: number; baseDelayMs?: number } = {}): Promise<HttpResult> {
  const max = opts.attempts ?? 3;
  const base = opts.baseDelayMs ?? Number(process.env.TRACKING_RETRY_BASE_MS || 500);
  let last: HttpResult = { status: 0, body: '', attempts: 0 };
  for (let i = 0; i < max; i++) {
    if (i > 0) await sleep(base * 4 ** (i - 1));
    try {
      const res = await fetch(url, { ...init, cache: 'no-store', signal: AbortSignal.timeout(opts.timeoutMs ?? 8000) });
      const body = await res.text().catch(() => '');
      last = { status: res.status, body: body.slice(0, 2000), attempts: i + 1 };
      if (res.status < 500 && res.status !== 429) return last;
    } catch (e) {
      last = { status: 0, body: '', attempts: i + 1, error: e instanceof Error ? (e.name === 'TimeoutError' ? 'tempo esgotado' : e.message) : String(e) };
    }
  }
  return last;
}
