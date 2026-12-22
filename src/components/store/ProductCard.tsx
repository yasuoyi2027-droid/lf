'use client';
import Link from 'next/link';
import Image from 'next/image';
import { useState } from 'react';
import { motion } from 'motion/react';
import { brl } from '@/lib/money';
import { swatch } from '@/lib/colors';
import type { CardProduct } from '@/lib/catalog';
import { Eye, Stars } from './icons';
import { FavoriteButton } from './Favorites';
import { useStore } from './StoreProvider';
import { useThemeTexts } from './ThemeTexts';

type Props = { p: CardProduct; index?: number; eager?: boolean; aboveFold?: boolean; sizes?: string };

export function ProductCard({ p, index = 0, eager = false, aboveFold = false, sizes = '(max-width: 991px) 50vw, 260px' }: Props) {
  const { inst, openQuickView, promoOf } = useStore();
  const { card } = useThemeTexts();
  const promo = card.promos && p.available ? promoOf(p.id)[0] : undefined;
  const [hovered, setHovered] = useState(false);
  const [altLoaded, setAltLoaded] = useState(false);
  const href = `/produtos/${p.handle}/`;
  const known = p.colors.filter(c => swatch(c));
  const showBullets = known.length > 1 || (known.length > 0 && p.colors.length > 1);
  const i = inst(p.priceCents);
  const [a, b] = p.images;

  return (
    <motion.div
      className="card"
      initial={eager || aboveFold ? false : { opacity: 0, y: 26 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.5, ease: [0.22, 0.61, 0.36, 1], delay: (index % 4) * 0.07 }}
      onPointerEnter={e => { if (e.pointerType === 'mouse') setHovered(true); }}
    >
      <div className={'card-in' + (p.available ? '' : ' sold')}>
        <Link className={'ph' + (b ? '' : ' single')} href={href} aria-label={p.title}>
          {p.discount > 0 && <div className="lbl-off">{p.discount}%<br />OFF</div>}
          {!p.available && <div className="lbl-stock">Esgotado</div>}
          {a && (
            <Image src={a.url} alt={a.alt} fill sizes={sizes} quality={75}
              {...(eager ? { preload: true, fetchPriority: 'high' as const, loading: 'eager' as const } : aboveFold ? { loading: 'eager' as const } : {})} />
          )}
          {b && hovered && (
            <Image src={b.url} alt="" fill sizes={sizes} className="alt" style={altLoaded ? { opacity: undefined } : { opacity: 0 }}
              onLoad={() => setAltLoaded(true)} />
          )}
          {showBullets && (
            <div className="bullets" aria-hidden>
              {known.slice(0, 4).map(c => <span key={c} title={c} style={{ background: swatch(c)! }} />)}
              {known.length > 4 && <i>+{known.length - 4}</i>}
            </div>
          )}
          {p.colors.length > 1 && <div className="ncores">{p.colors.length} cores</div>}
        </Link>
        <FavoriteButton id={p.id} title={p.title} />
        <Link className="info" href={href}>
          {promo && <div className="promo-tag">{promo.label}</div>}
          <div className="name">{p.title}</div>
          {p.rating && p.rating.count > 0 && (
            <div className="stars-row"><Stars value={p.rating.avg} size={11} /><span>({p.rating.count})</span></div>
          )}
          <div className="price-row">
            {p.compareAtCents && <span className="cmp">{brl(p.compareAtCents)}</span>}
            <span className="pr">{brl(p.priceCents)}</span>
          </div>
          <div className="inst">{card.installments && i && <><b>{i.n}x</b> de <b>{brl(i.eachCents)}</b> <span className="sj">sem juros</span></>}</div>
        </Link>
        {card.buy && <div className="acts">
          <button className={'btn-sm fill' + (p.available ? '' : ' notify')} onClick={() => openQuickView(p.handle)}
            aria-label={p.available ? `Comprar ${p.title}` : `Avise-me quando ${p.title} chegar`}>{p.available ? card.buyLabel : 'Avise-me'}</button>
          <button className="btn-sm ghost" onClick={() => openQuickView(p.handle)} aria-label={`Espiar ${p.title}`}><Eye c="currentColor" /><span className="lbl">Espiar</span></button>
        </div>}
      </div>
    </motion.div>
  );
}
