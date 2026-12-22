import 'server-only';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

const url = process.env.DATABASE_URL;
// the first Vercel build runs before the database exists: only the build may go on without it (nothing connects then)
if (!url && process.env.NEXT_PHASE !== 'phase-production-build') throw new Error('DATABASE_URL is not set (see .env.example)');

// Reuse one connection pool across hot reloads in dev and across invocations on Vercel.
const g = globalThis as unknown as { __pg?: ReturnType<typeof postgres> };
const client = g.__pg ?? postgres(url ?? 'postgres://build', { max: process.env.NODE_ENV === 'production' ? 5 : 10, prepare: false, connect_timeout: 15, idle_timeout: 30 });
if (process.env.NODE_ENV !== 'production') g.__pg = client;

export const db = drizzle(client, { schema });
export { schema };
