import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { MFA_SETUP_PATH, getSession, safeNext } from '@/lib/auth';
import { MfaVerifyForm } from '@/components/admin/two-factor-forms';

export const metadata: Metadata = { title: 'Código de verificação' };

export default async function MfaVerifyPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const [s, sp] = await Promise.all([getSession(), searchParams]);
  const next = safeNext(sp.next);
  if (!s) redirect('/admin/login/');
  if (s.mfa === 'ok') redirect(next);
  if (s.mfa === 'setup') redirect(MFA_SETUP_PATH);
  return (
    <div className="grid min-h-dvh place-items-center px-4 py-10">
      <MfaVerifyForm next={next} email={s.email} />
    </div>
  );
}
