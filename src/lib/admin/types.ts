// Shared admin types (safe to import from client components).
export type ActionResult<T = undefined> = { ok: true; data?: T; message?: string } | { ok: false; error: string };
