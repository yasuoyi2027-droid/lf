// Extra social icons for the footer (same stroke style as icons.tsx).
type P = { c?: string; s?: number };
export const Facebook = ({ c = '#fff', s = 20 }: P) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="1.8" aria-hidden><path d="M15 3h-2.5A3.5 3.5 0 009 6.5V10H6.5v3.5H9V21h3.5v-7.5H15l.5-3.5h-3V7a1 1 0 011-1H15z" /></svg>;
export const TikTok = ({ c = '#fff', s = 20 }: P) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="1.8" aria-hidden><path d="M14 3v11.5a3.5 3.5 0 11-3.5-3.5" /><path d="M14 3c.4 2.6 2.2 4.4 5 4.6" /></svg>;
export const YouTube = ({ c = '#fff', s = 20 }: P) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="1.8" aria-hidden><rect x="2.5" y="5.5" width="19" height="13" rx="4" /><path d="M10 9.5v5l4.5-2.5z" fill={c} /></svg>;
