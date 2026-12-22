// Live chat shared by the store and the admin. Client-safe.
export type ChatSettings = {
  enabled: boolean;
  /** name on the top of the chat */
  name: string;
  welcome: string;
  /** shown when nobody is answering */
  offline: string;
  /** free text: "Segunda a sexta, das 10h às 18h" */
  hours: string;
  /** ready answers for the attendant */
  quickReplies: string[];
};
export const CHAT_DEFAULTS: ChatSettings = {
  enabled: false, name: 'Atendimento', welcome: 'Oi! Como posso te ajudar?',
  offline: 'Agora não tem ninguém online. Deixe sua mensagem que a gente responde assim que voltar.', hours: '', quickReplies: [],
};
export const MAX_MESSAGE = 1500;

export type ChatProduct = { id: number; handle: string; title: string; imageUrl: string | null; priceCents: number; available: boolean };
export type ChatMsg = { id: number; sender: 'customer' | 'store' | 'system'; author: string | null; body: string; product: ChatProduct | null; at: string };

/** What the store browser gets. */
export type ChatState = {
  online: boolean;
  /** first name of who is answering */
  agent: string | null;
  chat: { name: string; hasContact: boolean; closed: boolean; typing: boolean; unread: number } | null;
  messages: ChatMsg[];
  /** suggestion for the first form when she is logged in */
  me?: { name: string; contact: string } | null;
};

export type InboxChat = {
  id: number; name: string; contact: string | null; status: 'open' | 'closed'; unread: number; last: string; lastSender: ChatMsg['sender'] | null; lastAt: string;
  here: boolean; assignedTo: string | null; assignedName: string | null;
};
export type InboxThread = {
  id: number; name: string; email: string | null; phone: string | null; page: string | null; status: 'open' | 'closed'; here: boolean; typing: boolean; seenAt: string | null; startedAt: string;
  assignedTo: string | null; messages: ChatMsg[]; more: boolean;
  /** verified: she was logged in with this e-mail; otherwise the e-mail was only typed in the chat */
  orders: { list: { id: number; number: number; status: string; totalCents: number; at: string; tracking: string | null }[]; verified: boolean };
};
