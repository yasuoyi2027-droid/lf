// Shared by the server (log) and the screen. alert: worth looking at.
export const SECURITY_KINDS = {
  login: { label: 'Entrou no painel' },
  login_new: { label: 'Entrou de um aparelho novo', alert: true },
  login_fail: { label: 'Errou a senha', alert: true },
  login_blocked: { label: 'Bloqueado por muitas tentativas', alert: true },
  mfa_fail: { label: 'Errou o código de 2 etapas', alert: true },
  mfa_on: { label: 'Ligou a proteção em 2 etapas' },
  mfa_off: { label: 'Desligou a proteção em 2 etapas', alert: true },
  password: { label: 'Trocou a própria senha' },
  password_reset: { label: 'Redefiniu a senha de outra pessoa', alert: true },
  user_new: { label: 'Criou um acesso', alert: true },
  user_role: { label: 'Mudou a permissão de alguém', alert: true },
  user_del: { label: 'Excluiu um acesso', alert: true },
  unlock: { label: 'Desbloqueou um acesso' },
  keys: { label: 'Mexeu em uma integração', alert: true },
  payments: { label: 'Mudou os pagamentos', alert: true },
  export: { label: 'Baixou dados', alert: true },
  cpf: { label: 'Viu o CPF de uma cliente' },
  erase: { label: 'Apagou os dados de uma cliente', alert: true },
} as const satisfies Record<string, { label: string; alert?: boolean }>;
export type SecurityKind = keyof typeof SECURITY_KINDS;
