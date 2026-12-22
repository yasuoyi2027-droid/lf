'use server';
import { z } from 'zod';
import { saveSetting } from '@/lib/settings';
import type { ChatSettings } from '@/lib/chat/types';
import { adminAction } from '../action';

const schema = z.object({
  enabled: z.boolean(), name: z.string().trim().min(1, 'Dê um nome para o chat.').max(30), welcome: z.string().trim().min(1, 'Escreva a primeira mensagem.').max(300),
  offline: z.string().trim().min(1, 'Escreva a mensagem de quando ninguém está online.').max(300), hours: z.string().trim().max(80), quickReplies: z.array(z.string().trim().max(500)).max(30),
});
export async function saveChatAction(input: ChatSettings) {
  return adminAction(async () => {
    const d = schema.parse(input);
    await saveSetting('chat', { ...d, quickReplies: d.quickReplies.filter(Boolean) });
  }, { message: 'Salvo!' });
}
