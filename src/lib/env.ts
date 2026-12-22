// Where is this code running? Used to hard-disable test-only switches on the real (Vercel) deploy.
// - onVercel(): any Vercel deployment (production or preview). Vercel sets VERCEL=1 at build and runtime.
// - testOverridesAllowed(): *_API_BASE / UTMIFY_API_URL / RESEND_API_BASE mock overrides. Only in `next dev` on a laptop.
export const onVercel = () => !!process.env.VERCEL || !!process.env.VERCEL_ENV;
export const isProduction = () => process.env.NODE_ENV === 'production' || process.env.VERCEL_ENV === 'production';
export const testOverridesAllowed = () => !onVercel() && !isProduction();

/** Returns the test override when allowed, else the real default. */
export function apiOverride(envValue: string | undefined, def: string): string {
  return ((testOverridesAllowed() && envValue) || def).replace(/\/+$/, '');
}
