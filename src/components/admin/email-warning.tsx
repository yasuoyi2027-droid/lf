import Link from 'next/link';
import { ArrowRight, MailWarning } from 'lucide-react';
import { loadIntegration } from '@/lib/integrations/config';

/**
 * Server component: yellow notice while Resend is not connected (order e-mails are only logged, never sent).
 * Only the owner can open Integrações, so staff get the same warning without the link.
 */
export async function EmailWarning({ isOwner, className = 'mb-4' }: { isOwner: boolean; className?: string }) {
  const resend = await loadIntegration('resend').catch(() => null);
  if (!resend || resend.configured) return null;
  return (
    <div role="status" className={`${className} flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] text-amber-900`}>
      <MailWarning className="h-4 w-4 shrink-0" />
      <p className="min-w-0 flex-1">Suas clientes ainda não recebem e-mails de pedido.{!isOwner && ' Peça para a dona da loja conectar o e-mail.'}</p>
      {isOwner && (
        <Link href="/admin/integracoes/?abrir=resend" className="inline-flex shrink-0 items-center gap-1 font-semibold underline underline-offset-2">
          Conectar e-mail <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      )}
    </div>
  );
}
