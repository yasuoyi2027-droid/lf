import Link from 'next/link';
import Image from 'next/image';
import type { StoreSettings } from '@/lib/settings';
import type { NavItem } from '@/lib/catalog';
import type { ThemeGlobal } from '@/lib/theme/schema';
import { Barcode, Insta, Mail, Pin, Shield, TruckIc, Wa } from './icons';
import { Facebook, TikTok, YouTube } from './sections/social-icons';

const BRAND_FILES = new Set(['visa', 'mastercard', 'amex', 'diners', 'aura', 'elo', 'hipercard', 'discover', 'pix']);
const BRAND_NAMES: Record<string, string> = { visa: 'Visa', mastercard: 'Mastercard', amex: 'American Express', diners: 'Diners Club', aura: 'Aura', elo: 'Elo', hipercard: 'Hipercard', discover: 'Discover', pix: 'Pix' };

type Props = { s: StoreSettings; dept: NavItem[]; footer: ThemeGlobal['footer']; social: ThemeGlobal['social'] };

export function Footer({ s, dept, footer: f, social }: Props) {
  const ct = s.contact;
  const methods = s.payments.methods;
  const brands = s.payments.brands.map(b => b.toLowerCase()).filter(b => BRAND_FILES.has(b) && methods.includes(b === 'pix' ? 'pix' : 'credit_card'));
  const parts = [methods.includes('pix') && 'Pix', methods.includes('credit_card') && `cartão em até ${s.payments.maxInstallments}x`, methods.includes('boleto') && 'boleto'].filter(Boolean) as string[];
  const payNote = parts.length ? `Pague com ${parts.length > 1 ? parts.slice(0, -1).join(', ') + ' ou ' + parts.at(-1) : parts[0]}` : '';
  const carriers = s.shipping.manualRates.map(r => r.name).filter(Boolean);
  const socials = [
    social.instagram && { href: social.instagram, label: 'Instagram', icon: <Insta /> },
    social.facebook && { href: social.facebook, label: 'Facebook', icon: <Facebook /> },
    social.tiktok && { href: social.tiktok, label: 'TikTok', icon: <TikTok /> },
    social.youtube && { href: social.youtube, label: 'YouTube', icon: <YouTube /> },
  ].filter(Boolean) as { href: string; label: string; icon: React.ReactNode }[];
  return (
    <footer className="ftr" data-section-id="footer" data-section-label="Rodapé">
      <div className="container">
        <div className="cols">
          <div>
            <h4>{f.menuTitle || 'Departamentos'}</h4>
            {dept.map(i => <Link key={i.href + i.title} href={i.href}>{i.title}</Link>)}
          </div>
          {f.showContact && (
            <div>
              <h4>{f.contactTitle || 'Entre em contato'}</h4>
              {ct.whatsapp && <a href={`https://wa.me/${ct.whatsapp.replace(/\D/g, '')}`} target="_blank" rel="noopener noreferrer"><Wa />{ct.whatsappDisplay || ct.whatsapp}</a>}
              {ct.email && <a href={`mailto:${ct.email}`}><Mail />{ct.email}</a>}
              {ct.address && <div className="r"><Pin />{ct.address}</div>}
              <Link href="/rastreio/"><TruckIc c="var(--color-primary-dark)" s={16} />Rastrear pedido</Link>
            </div>
          )}
          <div>
            <h4>{f.socialTitle || 'Permaneça conectado'}</h4>
            {socials.length > 0 && (
              <div className="ft-social">
                {socials.map(x => <a key={x.label} className="ig" href={x.href} target="_blank" rel="noopener noreferrer" aria-label={x.label}>{x.icon}</a>)}
              </div>
            )}
            {f.text && <p className="ft-text">{f.text}</p>}
          </div>
        </div>
        <div className="more">
          <div>
            {f.showPayments && (
              <>
                <h4>Meios de pagamento</h4>
                <div className="pay">
                  {brands.map(b => (
                    <span className="brand" key={b} title={BRAND_NAMES[b]}>
                      <Image src={`/payment/${b}.png`} alt={BRAND_NAMES[b]} width={150} height={93} sizes="38px" style={{ width: 'auto' }} />
                    </span>
                  ))}
                  {methods.includes('boleto') && <span className="boleto"><Barcode />BOLETO</span>}
                </div>
                {payNote && <p className="pay-note">{payNote}.</p>}
              </>
            )}
            <h4>Meios de envio</h4>
            <p className="ship-note">{carriers.length ? `Correios (${carriers.join(' e ')}) para todo o Brasil.` : 'Enviamos para todo o Brasil.'}</p>
          </div>
          <div className="seal"><Shield /><span><b>Site seguro</b>Pagamento processado com criptografia</span></div>
        </div>
      </div>
      <div className="legal"><div className="container" data-live="footer.legalText">{f.legalText}</div></div>
    </footer>
  );
}
