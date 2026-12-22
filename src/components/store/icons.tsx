// Line icons drawn like the original store's (stroke-only, thin).
type P = { c?: string; s?: number };

export const ChevDown = ({ c = 'var(--color-bg)', s = 12 }: P) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="1.6" aria-hidden><path d="M5 9l7 7 7-7" /></svg>;
export const ArrowL = () => <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="1.3" aria-hidden><path d="M15 4l-8 8 8 8" /></svg>;
export const ArrowR = () => <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="1.3" aria-hidden><path d="M9 4l8 8-8 8" /></svg>;
export const Eye = ({ c = 'var(--primary)' }: P) => <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="1.6" aria-hidden><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z" /><circle cx="12" cy="12" r="3" /></svg>;
export const Insta = ({ c = '#fff', s = 22 }: P) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="1.8" aria-hidden><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r=".8" fill={c} /></svg>;
export const InstaSmall = () => <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" aria-hidden><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /></svg>;
export const Wa = ({ c = 'var(--color-primary-dark)', s = 16 }: P) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="1.5" aria-hidden><path d="M12 3a9 9 0 00-7.7 13.6L3 21l4.5-1.2A9 9 0 1012 3z" /><path d="M9 8.5c0 3 2.5 6.5 6.5 6.5l1-1.6-2-1-1 .8c-1-.4-2.3-1.7-2.7-2.7l.8-1-1-2z" /></svg>;
export const Mail = ({ c = 'var(--color-primary-dark)', s = 16 }: P) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="1.5" aria-hidden><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 7l9 6 9-6" /></svg>;
export const Pin = ({ c = 'var(--color-primary-dark)', s = 16 }: P) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="1.5" aria-hidden><path d="M12 22s7-7 7-12a7 7 0 10-14 0c0 5 7 12 7 12z" /><circle cx="12" cy="10" r="2.5" /></svg>;
export const Clock = ({ c = 'var(--color-primary-dark)', s = 16 }: P) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="1.5" aria-hidden><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>;
export const CardIc = () => <svg width="18" height="14" viewBox="0 0 24 18" fill="none" stroke="var(--pink)" strokeWidth="1.4" aria-hidden><rect x="1" y="1" width="22" height="16" rx="2" /><path d="M1 6h22M5 12h6" /></svg>;
export const Truck = () => <svg width="18" height="14" viewBox="0 0 26 18" fill="none" stroke="#000" strokeWidth="1.3" aria-hidden><path d="M1 2h15v11H1zM16 6h5l4 4v3h-9" /><circle cx="6" cy="15" r="2" /><circle cx="20" cy="15" r="2" /></svg>;
export const TruckIc = ({ c = 'var(--color-bg)', s = 30 }: P) => <svg width={s} height={s} viewBox="0 0 26 24" fill="none" stroke={c} strokeWidth="1.1" aria-hidden><path d="M1 5h15v12H1zM16 9h5l4 4v4h-9" /><circle cx="6" cy="19" r="2" /><circle cx="20" cy="19" r="2" /></svg>;
export const Warn = () => <svg width="20" height="18" viewBox="0 0 24 22" fill="none" stroke="#d98b2b" strokeWidth="1.5" aria-hidden><path d="M12 2L1 21h22z" /><path d="M12 9v5M12 17v.5" /></svg>;
export const Info = () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#2a8fbd" strokeWidth="1.5" aria-hidden><circle cx="12" cy="12" r="10" /><path d="M12 11v6M12 7v.5" /></svg>;
export const Trash = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="1.4" aria-hidden><path d="M3 6h18M8 6V4h8v2M6 6l1 15h10l1-15" /></svg>;
export const Minus = () => <svg width="14" height="14" viewBox="0 0 24 24" stroke="#000" strokeWidth="2.4" aria-hidden><path d="M4 12h16" /></svg>;
export const Plus = () => <svg width="14" height="14" viewBox="0 0 24 24" stroke="#000" strokeWidth="2.4" aria-hidden><path d="M4 12h16M12 4v16" /></svg>;
export const SortIc = () => <svg width="16" height="18" viewBox="0 0 16 20" fill="none" stroke="#000" strokeWidth="1.4" aria-hidden><path d="M4 18V2M1 5l3-3 3 3M12 2v16M9 15l3 3 3-3" /></svg>;
export const FilterIc = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="1.6" aria-hidden><path d="M3 4h18l-7 8v7l-4 2v-9z" /></svg>;
export const X = ({ c = '#000', s = 20 }: P) => <svg width={s} height={s} viewBox="0 0 24 24" stroke={c} strokeWidth="1.6" aria-hidden><path d="M5 5l14 14M19 5L5 19" /></svg>;
export const Check = ({ c = '#fff', s = 16 }: P) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="2.6" aria-hidden><path d="M5 12l5 5 9-10" /></svg>;
export const Search = () => <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="var(--primary)" strokeWidth="1.3" aria-hidden><circle cx="10.5" cy="10.5" r="7.5" /><path d="M16 16l6 6" /></svg>;
export const Burger = () => <svg width="28" height="22" viewBox="0 0 28 22" stroke="var(--color-bg)" strokeWidth="1.6" aria-hidden><path d="M2 3h24M2 11h24M2 19h24" /></svg>;
export const Help = () => <svg width="36" height="30" viewBox="0 0 36 30" fill="none" stroke="var(--color-bg)" strokeWidth="1.3" aria-hidden><path d="M3 2h17a2 2 0 012 2v10a2 2 0 01-2 2H9l-5 4v-4H3a2 2 0 01-2-2V4a2 2 0 012-2z" /><path d="M24 8h9a2 2 0 012 2v10a2 2 0 01-2 2h-1v4l-5-4h-8a2 2 0 01-2-2v-2" /><path d="M6 7h11M6 11h8" /></svg>;
export const User = ({ s = 30 }: { s?: number }) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="var(--color-bg)" strokeWidth="1.1" aria-hidden><circle cx="12" cy="8" r="5" /><path d="M2.5 23c1.2-5.5 5-8 9.5-8s8.3 2.5 9.5 8" /></svg>;
export const CartIc = () => <svg width="34" height="30" viewBox="0 0 26 24" fill="none" stroke="var(--color-bg)" strokeWidth="1.1" aria-hidden><path d="M1 2h3.5l3.2 13.5h12.6L23.5 6H6" /><circle cx="9.5" cy="20" r="1.8" /><circle cx="18.5" cy="20" r="1.8" /></svg>;
export const CloseCircle = () => <svg width="30" height="30" viewBox="0 0 32 32" fill="none" stroke="var(--color-bg)" strokeWidth="1.3" aria-hidden><circle cx="16" cy="16" r="15" /><path d="M11 11l10 10M21 11L11 21" /></svg>;
export const Shield = () => <svg width="26" height="28" viewBox="0 0 24 26" fill="none" stroke="var(--color-primary-dark)" strokeWidth="1.5" aria-hidden><path d="M12 1l10 4v7c0 6.5-4.3 11.2-10 13C6.3 23.2 2 18.5 2 12V5z" /><path d="M7.5 12.5l3 3 6-6.5" /></svg>;
export const Barcode = () => <svg width="16" height="12" viewBox="0 0 24 16" fill="#333" aria-hidden><path d="M0 0h2v16H0zM4 0h1v16H4zM7 0h3v16H7zM12 0h1v16h-1zM15 0h2v16h-2zM19 0h1v16h-1zM22 0h2v16h-2z" /></svg>;
export const WaFill = () => <svg width="30" height="30" viewBox="0 0 24 24" fill="#fff" aria-hidden><path d="M12 2a10 10 0 00-8.6 15.1L2 22l5-1.3A10 10 0 1012 2zm0 18.2a8.2 8.2 0 01-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1112 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 01-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 00-.7.3 3 3 0 00-.9 2.2 5.2 5.2 0 001.1 2.8 11.9 11.9 0 004.6 4c1.7.7 2.4.8 3.2.7a2.8 2.8 0 001.8-1.3 2.3 2.3 0 00.2-1.3c-.1-.1-.3-.2-.5-.3z" /></svg>;

const SERVICE_PATHS: Record<string, React.ReactNode> = {
  whatsapp: <><path d="M16 5a11 11 0 00-9.4 16.6L5 27l5.6-1.5A11 11 0 1016 5z" /><path d="M12 12c0 4 3.4 8.6 8.6 8.6l1.3-2-2.6-1.3-1.3 1c-1.4-.6-3-2.2-3.6-3.6l1-1.3-1.3-2.6z" /></>,
  'credit-card': <><rect x="5" y="9" width="22" height="15" rx="2" /><path d="M5 13h22M8 20h6" /></>,
  shipping: <><path d="M3 10h15v12H3zM18 14h6l5 5v3H18" /><circle cx="9" cy="24" r="2.2" /><circle cx="24" cy="24" r="2.2" /></>,
  returns: <path d="M26 16a10 10 0 11-3-7.1M26 6v6h-6" />,
  security: <path d="M16 4l10 4v7c0 6.5-4.3 11.2-10 13C10.3 26.2 6 21.5 6 15V8z" />,
};
export function ServiceIcon({ name }: { name: string }) {
  const key = Object.keys(SERVICE_PATHS).find(k => name.includes(k));
  return <svg width="34" height="34" viewBox="0 0 32 32" fill="none" stroke="#000" strokeWidth="1.1" aria-hidden>{key ? SERVICE_PATHS[key] : <circle cx="16" cy="16" r="6" />}</svg>;
}

export function Stars({ value, size = 12 }: { value: number; size?: number }) {
  return (
    <span className="stars" aria-label={`${value.toLocaleString('pt-BR')} de 5 estrelas`} role="img">
      {[1, 2, 3, 4, 5].map(i => {
        const fill = Math.max(0, Math.min(1, value - (i - 1)));
        const id = `g${i}-${Math.round(fill * 100)}`;
        return (
          <svg key={i} width={size} height={size} viewBox="0 0 24 24" aria-hidden>
            <defs><linearGradient id={id}><stop offset={`${fill * 100}%`} stopColor="#f5a623" /><stop offset={`${fill * 100}%`} stopColor="#ddd9da" /></linearGradient></defs>
            <path fill={`url(#${id})`} d="M12 2l2.9 6.6 7.1.6-5.4 4.7 1.6 7.1L12 17.3 5.8 21l1.6-7.1L2 9.2l7.1-.6z" />
          </svg>
        );
      })}
    </span>
  );
}
