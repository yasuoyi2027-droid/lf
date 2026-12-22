'use server';
import { eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { db, schema } from '@/lib/db';
import { adminAction } from '../action';

const ids = z.array(z.number().int().positive()).min(1).max(500);

export async function markMessagesAction(messageIds: number[], isRead: boolean) {
  return adminAction(async () => {
    await db.update(schema.contactMessages).set({ isRead: !!isRead }).where(inArray(schema.contactMessages.id, ids.parse(messageIds)));
  }, { message: '' });
}

export async function deleteMessageAction(id: number) {
  return adminAction(async () => {
    await db.delete(schema.contactMessages).where(eq(schema.contactMessages.id, z.number().int().positive().parse(id)));
  }, { message: 'Mensagem excluída.' });
}

export async function deleteSubscriberAction(id: number) {
  return adminAction(async () => {
    await db.delete(schema.newsletterSubscribers).where(eq(schema.newsletterSubscribers.id, z.number().int().positive().parse(id)));
  }, { message: 'E-mail removido da lista.' });
}
