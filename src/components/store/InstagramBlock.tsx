import { Insta } from './icons';

export function InstagramBlock({ url, title = 'Estamos no instagram', buttonLabel = 'SIGA-NOS' }: { url: string; title?: string; buttonLabel?: string }) {
  const user = url.replace(/[?#].*$/, '').replace(/\/$/, '').split('/').pop();
  if (!url || !user) return null;
  return (
    <section className="insta">
      <a className="h" href={url} target="_blank" rel="noopener noreferrer"><Insta c="var(--action)" s={30} />{user}</a>
      {title && <p>{title}</p>}
      {buttonLabel && <a className="btn" href={url} target="_blank" rel="noopener noreferrer">{buttonLabel}</a>}
    </section>
  );
}
