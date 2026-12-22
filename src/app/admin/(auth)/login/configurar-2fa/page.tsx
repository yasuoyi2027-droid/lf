import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getSession, safeNext } from '@/lib/auth';
import { prepareMfaSetup } from '@/lib/admin/two-factor';
import { MfaSetupForm } from '@/components/admin/two-factor-forms';

export const metadata: Metadata = { title: 'Proteção em duas etapas' };

export default async function MfaSetupPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const [s, sp] = await Promise.all([getSession(), searchParams]);
  const next = safeNext(sp.next);
  if (!s) redirect('/admin/login/');
  if (s.totpEnabled) redirect(s.mfa === 'ok' ? next : '/admin/login/2fa/');
  const { qr, secretGrouped } = await prepareMfaSetup(s.id, s.email);
  return (
    <div className="grid min-h-dvh place-items-center px-4 py-10">
      <MfaSetupForm next={next} qr={qr} secret={secretGrouped} required={s.mfa === 'setup'} />
    </div>
  );
}
