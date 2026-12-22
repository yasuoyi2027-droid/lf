// Files sent from the admin on this computer. `next start` only knows the files that existed in public/ when it started,
// so the new ones are served here (with Range, which Safari needs for video). On Vercel everything is in the Blob.
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';

const TYPES: Record<string, string> = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime' };
const notFound = () => new Response('Not Found', { status: 404 });

export async function GET(req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  if (process.env.VERCEL) return notFound();
  const parts = (await ctx.params).path;
  const type = TYPES[parts.at(-1)?.split('.').pop() ?? ''];
  if (!type || parts.length > 3 || !parts.every(p => /^[\w-][\w.-]*$/.test(p))) return notFound();
  const file = path.join(/* turbopackIgnore: true */ process.cwd(), 'public', 'uploads', ...parts);
  const s = await stat(file).catch(() => null);
  if (!s?.isFile()) return notFound();
  const headers: Record<string, string> = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' };
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range') ?? '');
  let start = 0, end = s.size - 1;
  if (m && (m[1] || m[2])) {
    if (m[1]) { start = Number(m[1]); if (m[2]) end = Math.min(end, Number(m[2])); } else start = Math.max(0, s.size - Number(m[2]));
    if (start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${s.size}` } });
    headers['Content-Range'] = `bytes ${start}-${end}/${s.size}`;
  }
  headers['Content-Length'] = String(end - start + 1);
  return new Response(Readable.toWeb(createReadStream(file, { start, end })) as ReadableStream, { status: headers['Content-Range'] ? 206 : 200, headers });
}
