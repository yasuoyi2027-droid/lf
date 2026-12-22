'use client';
import { Download, UserX } from 'lucide-react';
import { anonymizeCustomerAction } from '@/lib/admin/actions/privacy';
import { btn } from '../ui/basic';
import { Button, useRunAction } from '../ui/controls';
import { useConfirm } from '../ui/feedback';

/** Owner only: LGPD data export (JSON) and anonymization of one customer. */
export function CustomerPrivacyActions({ email }: { email: string }) {
  const { run, pending } = useRunAction();
  const confirm = useConfirm();
  return (
    <>
      <a href={`/admin/exportar/cliente/?email=${encodeURIComponent(email)}`} className={btn('secondary')}><Download className="h-4 w-4" /> Exportar dados</a>
      <Button loading={pending} onClick={async () => {
        if (!(await confirm({
          title: 'Apagar os dados desta cliente?',
          message: 'Use quando a própria cliente pedir (LGPD). Nome, e-mail, telefone, CPF e endereço são apagados de todos os pedidos, avaliações e mensagens. Os pedidos continuam (números e valores). Não dá para desfazer.',
          confirmLabel: 'Apagar dados', danger: true,
        }))) return;
        run(() => anonymizeCustomerAction(email), { onSuccess: () => { window.location.href = '/admin/clientes/'; } });
      }}><UserX className="h-4 w-4" /> Apagar dados (anonimizar)</Button>
    </>
  );
}
