import { cookies, draftMode } from 'next/headers';
import { redirect } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';
import { PREVIEW_COOKIE } from '@/lib/admin-host';

// Turns the theme preview on for a logged-in admin and opens a store page.
// The store only shows the draft when the preview cookie is there AND the request has a valid admin session.
//   /admin/editor/preview/?path=/produtos/x/      → preview on
//   /admin/editor/preview/?sair=1&path=/          → preview off
export async function GET(req: Request) {
  await requireAdmin();
  const url = new URL(req.url);
  const raw = url.searchParams.get('path') || '/';
  const path = /^\/(?!\/)[^\\\s]*$/.test(raw) ? raw : '/';
  const jar = await cookies();
  if (jar.has('__prerender_bypass')) (await draftMode()).disable(); // left by the older version of the editor
  if (url.searchParams.get('sair')) jar.delete(PREVIEW_COOKIE);
  else jar.set(PREVIEW_COOKIE, '1', { httpOnly: true, sameSite: 'lax', secure: !!process.env.VERCEL || req.headers.get('x-forwarded-proto') === 'https', path: '/' });
  redirect(path);
}
