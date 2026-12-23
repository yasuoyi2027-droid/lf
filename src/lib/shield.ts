// First line of defence against floods, used by src/proxy.ts before anything touches the database.
// Counts live in the memory of each server instance: cheap (no query), but not shared between instances. Vercel's own
// network stops the big volumetric attacks; this stops one person or script from wearing the store out.
// The precise limits (login, checkout, coupons…) are the ones in Postgres: src/lib/rate-limit.ts.

type Slot = { n: number; until: number; banned: number };
export type Verdict = { ok: true } | { ok: false; retryAfter: number };

const WINDOW = 10_000; // 10 s
const BAN = 60_000;
const MAX_KEYS = 20_000; // the map itself must not become the way to exhaust memory

// Generous on purpose: phones on the same carrier share one IP, and each page prefetches its links (up to 40 requests).
// page: opened in the browser, or a client that does not say what it is (scripts). data: prefetches and fetch() calls.
const LIMITS = { page: 200, data: 800, write: 80, heavy: 25 } as const;
export type Kind = keyof typeof LIMITS;

const slots = new Map<string, Slot>();

function sweep(now: number) {
  for (const [k, s] of slots) if (s.until < now && s.banned < now) slots.delete(k);
  // still full: a flood from many addresses. Drops the oldest ones
  for (const k of slots.keys()) { if (slots.size < MAX_KEYS * 0.9) break; slots.delete(k); }
}

/** `cost` > 1 makes suspicious requests (scanners) reach the limit sooner. */
export function shield(ip: string, kind: Kind, cost = 1, now = Date.now()): Verdict {
  const key = `${kind}:${ip}`;
  let s = slots.get(key);
  if (!s || (s.until < now && s.banned < now)) {
    if (!s && slots.size >= MAX_KEYS) sweep(now);
    s = { n: 0, until: now + WINDOW, banned: 0 };
    slots.set(key, s);
  }
  if (s.banned > now) return { ok: false, retryAfter: Math.ceil((s.banned - now) / 1000) };
  s.n += cost;
  const limit = LIMITS[kind];
  if (s.n <= limit) return { ok: true };
  if (s.n > limit * 3) s.banned = now + BAN; // keeps hammering after being refused
  return { ok: false, retryAfter: Math.max(1, Math.ceil((Math.max(s.until, s.banned) - now) / 1000)) };
}

/** An IPv6 customer owns a whole /64 (billions of addresses): count the block, not the single address. */
export function ipBlock(ip: string): string {
  if (!ip.includes(':') || /^::ffff:\d+\./i.test(ip)) return ip.replace(/^::ffff:/i, '');
  const [head, tail] = ip.toLowerCase().split('%')[0].split('::');
  const a = head ? head.split(':') : [], b = tail ? tail.split(':') : [];
  const full = tail === undefined ? a : [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b];
  return full.slice(0, 4).map(x => x.replace(/^0+(?=.)/, '')).join(':') + '::/64';
}

/** Addresses only robots looking for holes ask for (WordPress, PHP, secrets, repositories). This store has none of them. */
export const isProbe = (path: string) =>
  /\.(php\d?|phtml|aspx?|jspx?|cgi|env|git|svn|htaccess|htpasswd|sql|bak|old|ini|ya?ml|sh|tar|gz|zip|rar)(\/|$|\.)/i.test(path)
  || /\/(wp-(admin|login|content|includes|json|config)|wordpress|xmlrpc|phpmyadmin|pma|cgi-bin|vendor\/phpunit|actuator|\.git|\.env|\.aws|\.ssh|\.vscode)(\/|$|\.)/i.test(path);

/**
 * Search engines, AI and store copiers: refused while the store is hidden (src/lib/search-visibility.ts).
 * Ad robots must never be here (AdsBot-Google, facebookexternalhit, meta-externalads, Bytespider/TikTokSpider, adidxbot): they check
 * the ads and draw the link preview.
 */
export const isSearchBot = (ua: string | null) =>
  !!ua && /googlebot|google-inspectiontool|googleother|google-cloudvertexbot|bingbot|bingpreview|msnbot|slurp|duckduckbot|duckassistbot|yandex(bot|images|mobile)|baiduspider|applebot|petalbot|seznambot|sogou|yeti\/|qwant|bravebot|mojeekbot|gptbot|oai-searchbot|chatgpt-user|claudebot|claude-(searchbot|user|web)|anthropic-ai|perplexity(bot|-user)|amazonbot|ccbot|cohere-ai|diffbot|youbot|ahrefs|semrush|mj12bot|dotbot|dataforseo|blexbot|serpstatbot|ia_archiver|archive\.org_bot/i.test(ua);
