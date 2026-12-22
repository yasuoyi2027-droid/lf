'use client';
// Home sections added by the theme editor (the original ones live in HomeBits/BannerSlider/InstagramBlock).
import Link from 'next/link';
import Image from 'next/image';
import { useRef, useState } from 'react';
import { motion } from 'motion/react';
import type { ImageRef } from '@/lib/theme/schema';
import type { Testimonial, Tile } from '@/lib/theme/data';
import { ArrowL, ArrowR, Stars } from '../icons';

const FOCAL: Record<string, string> = { top: 'center top', bottom: 'center bottom', left: 'left center', right: 'right center' };
const pos = (i: ImageRef | null | undefined) => (i?.focal ? FOCAL[i.focal] : undefined);
const fadeUp = { initial: { opacity: 0, y: 18 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true, margin: '-40px' }, transition: { duration: 0.5, ease: 'easeOut' } } as const;
const isExternal = (href: string) => /^https?:\/\//i.test(href);

function Btn({ href, children, className = 'ts-btn' }: { href: string; children: React.ReactNode; className?: string }) {
  if (!href) return <span className={className}>{children}</span>;
  return isExternal(href) ? <a className={className} href={href} target="_blank" rel="noopener noreferrer">{children}</a> : <Link className={className} href={href}>{children}</Link>;
}

export function SectionTitle({ children }: { children: React.ReactNode }) {
  return <motion.h2 initial={{ opacity: 0, y: 14 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.45 }}>{children}</motion.h2>;
}

/* ---------------- collection grid ---------------- */

export function CollectionGrid({ title, columns, tiles }: { title: string; columns: number; tiles: Tile[] }) {
  return (
    <section className="section ts-cg">
      {title && <SectionTitle>{title}</SectionTitle>}
      <div className="ts-grid" style={{ '--cols': columns } as React.CSSProperties}>
        {tiles.map((t, i) => (
          <motion.div key={t.id} initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.06, duration: 0.45 }}>
            <Link className="ts-tile" href={t.href}>
              {t.image && <Image src={t.image.url} alt={t.title} fill sizes={`(max-width: 991px) 50vw, ${Math.round(1140 / columns)}px`} style={{ objectPosition: pos(t.image) }} />}
              <span>{t.title}</span>
            </Link>
          </motion.div>
        ))}
      </div>
    </section>
  );
}

/* ---------------- image with text ---------------- */

export function ImageWithText({ image, imagePosition, heading, html, buttonLabel, buttonLink, tone }: {
  image: ImageRef | null; imagePosition: string; heading: string; html: string; buttonLabel: string; buttonLink: string; tone: string;
}) {
  return (
    <section className={`ts-iwt tone-${tone}${imagePosition === 'right' ? ' rev' : ''}`}>
      <motion.div className="ts-iwt-img" {...fadeUp}>
        {image ? <Image src={image.url} alt={heading || ''} fill sizes="(max-width: 991px) 100vw, 570px" style={{ objectPosition: pos(image) }} /> : <div className="ts-ph" />}
      </motion.div>
      <motion.div className="ts-iwt-txt" {...fadeUp} transition={{ ...fadeUp.transition, delay: 0.1 }}>
        {heading && <h2>{heading}</h2>}
        {html && <div className="ts-rte" dangerouslySetInnerHTML={{ __html: html }} />}
        {buttonLabel && <Btn href={buttonLink}>{buttonLabel}</Btn>}
      </motion.div>
    </section>
  );
}

/* ---------------- rich text ---------------- */

export function RichTextSection({ heading, html, align, buttonLabel, buttonLink, tone }: { heading: string; html: string; align: string; buttonLabel: string; buttonLink: string; tone: string }) {
  return (
    <section className={`ts-rt tone-${tone}`} style={{ textAlign: align === 'left' ? 'left' : 'center' }}>
      <motion.div className="ts-rt-in" {...fadeUp}>
        {heading && <h2>{heading}</h2>}
        {html && <div className="ts-rte" dangerouslySetInnerHTML={{ __html: html }} />}
        {buttonLabel && <Btn href={buttonLink}>{buttonLabel}</Btn>}
      </motion.div>
    </section>
  );
}

/* ---------------- single image banner ---------------- */

export function ImageBanner({ image, mobileImage, link, alt, heading, text, buttonLabel, textColor, overlay }: {
  image: ImageRef; mobileImage: ImageRef | null; link: string; alt: string; heading: string; text: string; buttonLabel: string; textColor: string; overlay: number;
}) {
  const m = mobileImage ?? image;
  const ratio = (i: ImageRef, w: number, h: number) => `${i.width || w} / ${i.height || h}`;
  const hasText = !!(heading || text || buttonLabel);
  const pics = (
    <>
      <div className="ts-bn-d" style={{ aspectRatio: ratio(image, 1580, 600) }}><Image src={image.url} alt={alt} fill sizes="100vw" style={{ objectPosition: pos(image) }} /></div>
      <div className="ts-bn-m" style={{ aspectRatio: ratio(m, 1024, 1280) }}><Image src={m.url} alt={alt} fill sizes="100vw" style={{ objectPosition: pos(m) }} /></div>
      {hasText && (
        <div className="ts-bn-over" style={{ background: `rgba(0,0,0,${overlay / 100})`, color: textColor || '#fff' }}>
          <motion.div {...fadeUp}>
            {heading && <h2>{heading}</h2>}
            {text && <p>{text}</p>}
            {buttonLabel && <span className="ts-btn light">{buttonLabel}</span>}
          </motion.div>
        </div>
      )}
    </>
  );
  return (
    <section className="ts-bn">
      {link ? (isExternal(link) ? <a href={link} target="_blank" rel="noopener noreferrer" aria-label={alt || heading || 'Banner'}>{pics}</a> : <Link href={link} aria-label={alt || heading || 'Banner'}>{pics}</Link>) : pics}
    </section>
  );
}

/* ---------------- video (YouTube, loads only on play) ---------------- */

export function VideoSection({ title, id }: { title: string; id: string }) {
  const [play, setPlay] = useState(false);
  return (
    <section className="section ts-vid">
      {title && <SectionTitle>{title}</SectionTitle>}
      <motion.div className="ts-vid-box" {...fadeUp}>
        {play ? (
          <iframe src={`https://www.youtube.com/embed/${id}?autoplay=1&rel=0&playsinline=1`} title={title || 'Vídeo'} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
        ) : (
          <button onClick={() => setPlay(true)} aria-label={`Assistir ${title || 'vídeo'}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`} alt="" loading="lazy" />
            <span className="ts-play"><svg width="26" height="26" viewBox="0 0 24 24" fill="#fff" aria-hidden><path d="M8 5v14l11-7z" /></svg></span>
          </button>
        )}
      </motion.div>
    </section>
  );
}

/* ---------------- testimonials ---------------- */

export function Testimonials({ title, reviews }: { title: string; reviews: Testimonial[] }) {
  const track = useRef<HTMLDivElement>(null);
  const scroll = (dir: number) => track.current?.scrollBy({ left: dir * track.current.clientWidth * 0.8, behavior: 'smooth' });
  return (
    <section className="section ts-rev">
      {title && <SectionTitle>{title}</SectionTitle>}
      <div className="carousel">
        <button className="c-arrow l" onClick={() => scroll(-1)} aria-label="Anteriores"><ArrowL /></button>
        <div className="ts-rev-track" ref={track}>
          {reviews.map((r, i) => (
            <motion.article key={r.id} className="ts-rev-card" initial={{ opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: Math.min(i, 4) * 0.06, duration: 0.45 }}>
              <Stars value={r.rating} size={15} />
              {r.title && <b className="t">{r.title}</b>}
              <p>{r.body}</p>
              <div className="who"><span>{r.name}</span>{r.verified && <small>Compra verificada</small>}</div>
              <Link className="prod" href={`/produtos/${r.product.handle}/`}>
                {r.product.image && <Image src={r.product.image} alt="" width={36} height={48} sizes="36px" />}
                <span>{r.product.title}</span>
              </Link>
            </motion.article>
          ))}
        </div>
        <button className="c-arrow r" onClick={() => scroll(1)} aria-label="Próximos"><ArrowR /></button>
      </div>
    </section>
  );
}
