// Exchanges and returns asked by the customer on the store. Client-safe.
export type ExchangeSettings = {
  enabled: boolean;
  /** days after the delivery to ask (never less than 7: it is the legal right to give up, CDC art. 49) */
  days: number;
  /** days for a piece with a defect (CDC art. 26: 90 for durable goods) */
  defectDays: number;
  /** what she reads before sending the request */
  rules: string;
};
export const EXCHANGE_DEFAULTS: ExchangeSettings = {
  enabled: true, days: 7, defectDays: 90,
  rules: 'A peça precisa estar sem uso, sem lavar e com a etiqueta. Não mande nada pelos Correios antes de receber a nossa resposta com o código de postagem.',
};
export type ExchangeKind = 'exchange' | 'return' | 'defect';
export type ExchangeStatus = 'requested' | 'approved' | 'received' | 'done' | 'refused' | 'cancelled';
export const KIND_LABEL: Record<ExchangeKind, string> = { exchange: 'Troca', return: 'Devolução', defect: 'Defeito' };
export const KIND_TEXT: Record<ExchangeKind, string> = { exchange: 'Quero trocar por outro tamanho ou cor', return: 'Desisti da compra e quero devolver', defect: 'A peça veio com defeito ou errada' };
export const STATUS_LABEL: Record<ExchangeStatus, string> = { requested: 'Esperando resposta', approved: 'Aprovada: esperando a peça', received: 'Peça recebida', done: 'Finalizada', refused: 'Recusada', cancelled: 'Cancelada' };
