import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { MFA_SETUP_PATH, MFA_VERIFY_PATH, getSession, safeNext } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { LoginForm } from '@/components/admin/login-form';

export const metadata: Metadata = { title: 'Entrar' };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const [{ store }, sp, s] = await Promise.all([getSettings(), searchParams, getSession()]);
  const next = safeNext(sp.next);
  const q = next !== '/admin/' ? `?next=${encodeURIComponent(next)}` : '';
  if (s?.mfa === 'ok') redirect(next);
  if (s?.mfa === 'verify') redirect(MFA_VERIFY_PATH + q);
  if (s?.mfa === 'setup') redirect(MFA_SETUP_PATH + q);
  return (
    <div className="relative grid min-h-dvh place-items-center overflow-hidden px-4 py-10">
      <div aria-hidden className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-[#dcaeb5]/40 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-40 -right-32 h-[28rem] w-[28rem] rounded-full bg-[#7a2e3f]/20 blur-3xl" />
      <LoginForm storeName={store.name} next={next === '/admin/' ? '' : next} />
    </div>
  );
}
