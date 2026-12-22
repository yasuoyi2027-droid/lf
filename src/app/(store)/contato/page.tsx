import type { Metadata } from 'next';
import { getSettings } from '@/lib/settings';
import { Crumbs } from '@/components/store/ListingView';
import Link from 'next/link';
import { ChatButton } from '@/components/store/ChatButton';
import { ContactForm } from '@/components/store/ContactForm';
import { Clock, Insta, Mail, Pin, Wa } from '@/components/store/icons';
import { HomeSections } from '@/components/store/sections/HomeSections';
import { getStoreTheme } from '@/lib/theme/store';

export const metadata: Metadata = { title: 'Contato', alternates: { canonical: '/contato/' } };

export default async function ContactPage() {
  const [{ contact: ct, chat, exchanges }, { doc, preview }] = await Promise.all([getSettings(), getStoreTheme()]);
  const t = doc.templates.contact; // Personalizar loja → Página de contato
  const title = String(t.title || 'Contato');
  const subtitle = String(t.subtitle || ct.contactSubtitle || '');
  const ig = ct.instagram.replace(/\/$/, '').split('/').pop();
  const page = (
    <>
      <div className="page-head">
        <Crumbs items={[{ title: 'Início', href: '/' }, { title }]} />
        <h1>{title}</h1>
        {subtitle && <p className="sub">{subtitle}</p>}
      </div>
      <div className={'contact' + (t.showForm === false ? ' no-form' : '')}>
        <div className="box info">
          <div className="lbl">{String(t.infoTitle || 'Atendimento')}</div>
          {chat.enabled && <ChatButton />}
          {ct.whatsapp && <a className="r" href={`https://wa.me/${ct.whatsapp.replace(/\D/g, '')}`} target="_blank" rel="noopener noreferrer"><span className="ic"><Wa /></span>{ct.whatsappDisplay || ct.whatsapp}</a>}
          {ct.email && <a className="r" href={`mailto:${ct.email}`}><span className="ic"><Mail /></span>{ct.email}</a>}
          {ct.instagram && <a className="r" href={ct.instagram} target="_blank" rel="noopener noreferrer"><span className="ic"><Insta c="var(--color-primary-dark)" s={16} /></span>@{ig}</a>}
          {ct.address && <div className="r"><span className="ic"><Pin /></span>{ct.address}</div>}
          {exchanges.enabled && <Link className="link-more" href="/trocar/">Trocar ou devolver uma peça</Link>}
          {ct.hours && <><hr /><div className="r" style={{ padding: 0 }}><span className="ic"><Clock /></span><small>{ct.hours}</small></div></>}
        </div>
        {t.showForm !== false && <ContactForm />}
      </div>
    </>
  );
  return (
    <>
      {preview ? <div data-section-id="contact" data-section-label="Página de contato">{page}</div> : page}
      <HomeSections sections={doc.areas['contact.bottom']} preview={preview} />
    </>
  );
}
