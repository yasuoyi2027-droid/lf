'use server';
import { z } from 'zod';
import { anonymizeCustomer } from '@/lib/privacy';
import { logSecurity } from '@/lib/security-log';
import { adminAction } from '../action';

/** LGPD "apagar meus dados": owner only. Orders stay (values/products) but lose name, e-mail, phone, CPF and address. */
export async function anonymizeCustomerAction(email: string) {
  return adminAction(async me => {
    const e = z.string().trim().toLowerCase().email().max(200).parse(email);
    await logSecurity('erase', { userId: me.id, who: me.name });
    return anonymizeCustomer(e);
  }, { owner: true, message: 'Dados pessoais apagados. Os pedidos continuam no sistema, sem nome, e-mail, telefone, CPF ou endereço.' });
}
