// Friendly pt-BR messages for Mercado Pago status / status_detail. Safe to import on the client.
const DETAIL: Record<string, string> = {
  accredited: 'Pagamento aprovado! 🎉',
  pending_contingency: 'Estamos processando o pagamento. Em até 2 dias úteis você recebe o resultado por e-mail.',
  pending_review_manual: 'Seu pagamento está em análise. Em até 2 dias úteis avisamos por e-mail se foi aprovado.',
  pending_waiting_payment: 'Aguardando o pagamento.',
  pending_waiting_transfer: 'Aguardando o pagamento.',
  cc_rejected_bad_filled_card_number: 'Confira o número do cartão.',
  cc_rejected_bad_filled_date: 'Confira a data de validade do cartão.',
  cc_rejected_bad_filled_other: 'Confira os dados do cartão.',
  cc_rejected_bad_filled_security_code: 'Confira o código de segurança (CVV) do cartão.',
  cc_rejected_blacklist: 'Não conseguimos processar seu pagamento. Use outro cartão ou pague com Pix.',
  cc_rejected_call_for_authorize: 'Você precisa autorizar o pagamento com a operadora do cartão. Ligue para ela e tente de novo.',
  cc_rejected_card_disabled: 'Seu cartão não está ativo. Ligue para a operadora ou use outro cartão.',
  cc_rejected_card_error: 'Não conseguimos processar o pagamento com este cartão. Tente outro cartão ou Pix.',
  cc_rejected_duplicated_payment: 'Você já fez um pagamento com esse valor. Se precisar pagar de novo, use outro cartão ou o Pix.',
  cc_rejected_high_risk: 'Seu pagamento foi recusado por segurança. Tente pagar com Pix ou outro cartão.',
  cc_rejected_insufficient_amount: 'O cartão não tem limite suficiente. Tente outro cartão ou Pix.',
  cc_rejected_invalid_installments: 'O cartão não aceita esse número de parcelas. Escolha outro parcelamento.',
  cc_rejected_max_attempts: 'Você atingiu o limite de tentativas com este cartão. Use outro cartão ou Pix.',
  cc_rejected_other_reason: 'A operadora não aprovou o pagamento. Use outro cartão ou pague com Pix.',
  cc_rejected_3ds_challenge: 'O banco não confirmou a autenticação do cartão. Tente de novo ou use Pix.',
  cc_amount_rate_limit_exceeded: 'O valor ultrapassa o limite do cartão. Tente outro cartão ou Pix.',
  rejected_by_bank: 'O banco recusou o pagamento. Tente outro cartão ou Pix.',
  rejected_insufficient_data: 'Faltaram dados para processar o pagamento. Confira e tente de novo.',
  expired: 'O prazo de pagamento expirou.',
  by_collector: 'Pagamento cancelado.',
  by_payer: 'Pagamento cancelado.',
};

export function paymentMessage(status: string, detail?: string | null): string {
  // a stale "pending_*" detail (e.g. kept from the Pix creation) must not hide a final status
  if (detail && DETAIL[detail] && !(detail.startsWith('pending') && status !== 'pending' && status !== 'in_process')) return DETAIL[detail];
  switch (status) {
    case 'approved': return 'Pagamento aprovado! 🎉';
    case 'in_process': return 'Seu pagamento está em análise. Avisamos por e-mail assim que for aprovado.';
    case 'pending': return 'Aguardando o pagamento.';
    case 'rejected': return 'O pagamento não foi aprovado. Tente outro cartão ou pague com Pix.';
    case 'cancelled': return 'Pagamento cancelado.';
    case 'refunded': return 'Pagamento estornado.';
    default: return 'Não foi possível processar o pagamento.';
  }
}

/** pt-BR word for a payment status (order timeline, admin). */
export function paymentStatusLabel(status: string): string {
  return ({ approved: 'aprovado', in_process: 'em análise', pending: 'aguardando pagamento', rejected: 'recusado', cancelled: 'cancelado', refunded: 'estornado', expired: 'expirado' } as Record<string, string>)[status] ?? status;
}
