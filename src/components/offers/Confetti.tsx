'use client';
// Confetti in the store colors, drawn on one canvas that removes itself. No library.
const EVENT = 'lf:confetti';

export function throwConfetti(from?: { x: number; y: number }) {
  if (typeof window === 'undefined' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cv = document.createElement('canvas');
  cv.setAttribute('aria-hidden', 'true');
  Object.assign(cv.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: '2147482000' });
  const dpr = Math.min(2, devicePixelRatio || 1);
  const W = innerWidth, H = innerHeight;
  cv.width = W * dpr; cv.height = H * dpr;
  const g = cv.getContext('2d');
  if (!g) return;
  document.body.appendChild(cv);
  g.scale(dpr, dpr);
  const root = getComputedStyle(document.querySelector('.lf, [data-theme-root]') ?? document.documentElement);
  const colors = [...['--color-primary', '--color-pink', '--color-primary-dark'].map(v => root.getPropertyValue(v).trim()).filter(Boolean), '#f6c453', '#ffffff'];
  const o = from ?? { x: W / 2, y: H * 0.35 };
  const bits = Array.from({ length: W < 600 ? 90 : 150 }, (_, i) => {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4, v = 5 + Math.random() * 11;
    return { x: o.x, y: o.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, w: 5 + Math.random() * 6, h: 7 + Math.random() * 8, r: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.35, c: colors[i % colors.length], round: Math.random() < 0.3 };
  });
  const t0 = performance.now();
  let last = t0;
  const frame = (t: number) => {
    const k = Math.min(2.5, (t - last) / 16.7); last = t;
    const age = t - t0;
    g.clearRect(0, 0, W, H);
    g.globalAlpha = age > 1900 ? Math.max(0, 1 - (age - 1900) / 700) : 1;
    for (const b of bits) {
      b.vy += 0.32 * k; b.vx *= 0.985; b.vy *= 0.985;
      b.x += b.vx * k; b.y += b.vy * k; b.r += b.vr * k;
      g.save(); g.translate(b.x, b.y); g.rotate(b.r); g.scale(1, Math.abs(Math.cos(b.r * 1.7)) * 0.8 + 0.2);
      g.fillStyle = b.c;
      if (b.round) { g.beginPath(); g.arc(0, 0, b.w / 2, 0, 6.29); g.fill(); } else g.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
      g.restore();
    }
    if (age < 2600) requestAnimationFrame(frame); else cv.remove();
  };
  requestAnimationFrame(frame);
  setTimeout(() => cv.remove(), 4000); // a tab in the background stops the frames
  dispatchEvent(new Event(EVENT));
}

const KEY = 'lf_earned_v1';
/** Confetti only for the prize bar, once per prize in a visit (taking a piece out and putting it back does not repeat it). */
export function celebrateEarned(earned: number, on: boolean) {
  let before = 0;
  try { before = Number(sessionStorage.getItem(KEY) || 0); if (earned > before) sessionStorage.setItem(KEY, String(earned)); } catch { return; }
  if (on && earned > before) throwConfetti();
}
