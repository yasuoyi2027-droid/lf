'use client';
import Image from 'next/image';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { discountPercent } from '@/lib/money';
import type { Img, ProductDetail, Variant } from '@/lib/catalog';
import { Stars, Truck } from './icons';
import { VariantPicker, type PageBlock } from './VariantPicker';
import { beacon } from './beacon';
import { FavoriteButton } from './Favorites';
import type { ProductVideo } from '@/lib/video';
import type { KitView } from '@/lib/offers/types';

type Props = {
  p: Pick<ProductDetail, 'id' | 'handle' | 'title' | 'images' | 'options' | 'variants' | 'sizeTable' | 'video'>;
  crumbs: React.ReactNode;
  rating: { avg: number; count: number } | null;
  /** from the theme (Personalizar loja → Página do produto) */
  showShipping?: boolean;
  /** order of the parts beside the photo */
  layout: PageBlock[];
  /** parts made on the server, by id */
  nodes: Record<string, React.ReactNode>;
  kits?: KitView[];
};

export function ProductView({ p, crumbs, rating, showShipping = true, layout, nodes, kits }: Props) {
  const [variant, setVariant] = useState<Variant | null>(null);
  const [goTo, setGoTo] = useState<{ i: number; n: number }>({ i: -1, n: 0 });
  const onVariant = useCallback((v: Variant | null) => setVariant(v), []);
  const onImage = useCallback((i: number) => setGoTo(g => ({ i, n: g.n + 1 })), []);
  useEffect(() => { beacon('product_view', { productId: p.id, valueCents: p.variants[0]?.priceCents, name: p.title }); }, [p.id]);
  const off = variant ? discountPercent(variant.priceCents, variant.compareAtCents) : 0;
  // phone only: with something above the photos the column opens up and every part follows its number (store.css)
  const photosAt = layout.findIndex(b => b.type === 'p-photos');
  return (
    <div className={photosAt > 0 ? 'pdp pdp-mix' : 'pdp'} style={{ '--photos': photosAt } as React.CSSProperties}>
      <Gallery images={p.images} video={p.video} off={off} goTo={goTo} title={p.title} />
      <div className="pi">
        {crumbs}
        <VariantPicker p={p} onVariant={onVariant} onImage={onImage} stickyBar kits={kits} layout={layout} nodes={{
          ...nodes,
          'p-title': <div className="pi-top"><h1>{p.title}</h1><FavoriteButton id={p.id} title={p.title} variant="page" /></div>,
          'p-rating': rating && rating.count > 0 && (
            <a className="rating-link" href="#avaliacoes"><Stars value={rating.avg} size={14} /> {rating.avg.toLocaleString('pt-BR')} ({rating.count} {rating.count === 1 ? 'avaliação' : 'avaliações'})</a>
          ),
          // quotes use a variant in stock: a sold-out one would return no options ("no shipping to this CEP")
          'p-cep': showShipping && <ShippingCalc variantId={(variant?.available ? variant : p.variants.find(x => x.available) ?? variant ?? p.variants[0]).id} />,
        }} />
      </div>
    </div>
  );
}

function Gallery({ images, video, off, goTo, title }: { images: Img[]; video: ProductVideo | null; off: number; goTo: { i: number; n: number }; title: string }) {
  const track = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [zoom, setZoom] = useState<number | null>(null);

  const scrollTo = useCallback((i: number) => {
    const t = track.current; if (!t) return;
    const el = t.children[i] as HTMLElement | undefined;
    if (el) t.scrollTo({ left: el.offsetLeft - (t.children[0] as HTMLElement).offsetLeft, behavior: 'smooth' });
    setActive(i);
  }, []);
  // only when the user picks a variant (never on first load)
  useEffect(() => { if (goTo.n > 0 && goTo.i >= 0) scrollTo(goTo.i); }, [goTo, scrollTo]);

  const onScroll = () => {
    const t = track.current; if (!t || t.children.length < 2) return;
    const step = (t.children[1] as HTMLElement).offsetLeft - (t.children[0] as HTMLElement).offsetLeft;
    const i = Math.round(t.scrollLeft / step);
    if (i !== active) { setActive(i); setZoom(null); }
  };

  const move = (e: React.MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const img = e.currentTarget.querySelector('img');
    if (img) img.style.transformOrigin = `${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`;
  };

  if (!images.length) return <div />;
  return (
    <>
      <div className="thumbs" role="tablist" aria-label="Fotos">
        {images.map((im, i) => (
          <button key={im.url} className={i === active ? 'on' : ''} onClick={() => scrollTo(i)} role="tab" aria-selected={i === active} aria-label={`Foto ${i + 1}`}>
            <Image src={im.url} alt="" width={96} height={128} sizes="96px" />
          </button>
        ))}
        {video && <button className={'v' + (active === images.length ? ' on' : '')} onClick={() => scrollTo(images.length)} role="tab" aria-selected={active === images.length} aria-label="Vídeo"><Image src={images[0].url} alt="" width={96} height={128} sizes="96px" /><PlayIc /></button>}
      </div>
      <div className="gal-col" data-section-id="p-photos" data-section-label="Fotos">
        <div className="gal">
          <AnimatePresence>{off > 0 && <motion.div className="lbl-off" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}>{off}%<br />OFF</motion.div>}</AnimatePresence>
          <div className="gal-track" ref={track} onScroll={onScroll}>
            {images.map((im, i) => (
              <div key={im.url} className={'gal-slide' + (zoom === i ? ' zoom' : '')}
                onMouseEnter={() => setZoom(i)} onMouseLeave={() => setZoom(null)} onMouseMove={move}>
                <Image src={im.url} alt={i === 0 ? im.alt : `${title} - foto ${i + 1}`} fill sizes="(max-width: 991px) 90vw, 640px" quality={85}
                  {...(i === 0 ? { preload: true, fetchPriority: 'high' as const, loading: 'eager' as const } : {})} />
              </div>
            ))}
            {video && <VideoSlide video={video} active={active === images.length} poster={images[0].url} title={title} />}
          </div>
          {video && active !== images.length && <button type="button" className="gal-play" onClick={() => scrollTo(images.length)}><PlayIc s={14} />Ver vídeo</button>}
        </div>
        <div className="gal-count" aria-live="polite">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={active} style={{ display: 'inline-block' }} initial={{ y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -10, opacity: 0 }} transition={{ duration: 0.2 }}>{active + 1}</motion.span>
          </AnimatePresence>
          {' / '}{images.length + (video ? 1 : 0)}
        </div>
      </div>
    </>
  );
}

const PlayIc = ({ s = 26 }: { s?: number }) => <svg className="play" width={s} height={s} viewBox="0 0 24 24" fill="#fff" aria-hidden><path d="M7 4.5v15l12.5-7.5z" /></svg>;

/** Last slide. The file plays only while it is on screen; YouTube is loaded only after a tap (no cookies before that). */
function VideoSlide({ video, active, poster, title }: { video: ProductVideo; active: boolean; poster: string; title: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [yt, setYt] = useState(false);
  useEffect(() => { const v = ref.current; if (!v) return; if (active) v.play().catch(() => {}); else v.pause(); }, [active]);
  return (
    <div className="gal-slide video">
      {video.kind === 'file' ? <video ref={ref} src={video.url} controls muted loop playsInline preload="none" aria-label={`Vídeo: ${title}`} />
        : yt && active ? <iframe src={`https://www.youtube-nocookie.com/embed/${video.id}?autoplay=1&rel=0&playsinline=1`} title={`Vídeo: ${title}`} allow="autoplay; encrypted-media; fullscreen" allowFullScreen />
          : <button type="button" onClick={() => setYt(true)} aria-label="Assistir ao vídeo"><Image src={poster} alt="" fill sizes="(max-width: 991px) 90vw, 640px" /><PlayIc s={64} /></button>}
    </div>
  );
}

type Quote = { id: string; name: string; carrier?: string; priceCents: number; days: number | null };

function ShippingCalc({ variantId }: { variantId: number }) {
  const [cep, setCep] = useState('');
  const [state, setState] = useState<{ status: 'idle' | 'loading' | 'ok' | 'err'; msg?: string; options?: Quote[] }>({ status: 'idle' });
  const fmt = (v: string) => { const d = v.replace(/\D/g, '').slice(0, 8); return d.length > 5 ? d.slice(0, 5) + '-' + d.slice(5) : d; };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const digits = cep.replace(/\D/g, '');
    if (digits.length !== 8) { setState({ status: 'err', msg: 'Digite um CEP válido com 8 números.' }); return; }
    setState({ status: 'loading' });
    try {
      const r = await fetch('/api/checkout/shipping-quote/', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ cep: digits, items: [{ variantId, quantity: 1 }] }) });
      const d = (await r.json().catch(() => ({}))) as { options?: Quote[]; error?: string };
      if (r.status === 429 || r.status === 400) { setState({ status: 'err', msg: d.error || 'Confira o CEP e tente de novo.' }); return; }
      if (!r.ok) throw new Error(String(r.status));
      if (!d.options?.length) { setState({ status: 'err', msg: 'Não encontramos opções de envio para esse CEP.' }); return; }
      setState({ status: 'ok', options: d.options });
    } catch {
      setState({ status: 'err', msg: 'Não foi possível calcular o frete agora. Você verá as opções de envio na finalização da compra.' });
    }
  };
  const brlLocal = (c: number) => (c === 0 ? 'Grátis' : 'R$' + (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 }));
  return (
    <div className="ship">
      <div className="t"><Truck /><span>Meios de envio</span></div>
      <form className="row" onSubmit={submit}>
        <input placeholder="Seu CEP" inputMode="numeric" autoComplete="postal-code" aria-label="Seu CEP" value={cep} onChange={e => setCep(fmt(e.target.value))} />
        <button disabled={state.status === 'loading'}>{state.status === 'loading' ? <span className="spinner" style={{ width: 18, height: 18, borderWidth: 2 }} /> : 'CALCULAR'}</button>
      </form>
      <a className="nk" href="https://buscacepinter.correios.com.br/app/endereco/index.php" target="_blank" rel="noopener noreferrer">Não sei meu CEP</a>
      <AnimatePresence mode="wait">
        {state.status === 'err' && <motion.div key="e" className="msg" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>{state.msg}</motion.div>}
        {state.status === 'ok' && (
          <motion.div key="o" className="opts" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
            {state.options!.map(o => (
              <div key={o.id}>
                <span>{o.name}{o.carrier && o.carrier !== o.name ? <small> · {o.carrier}</small> : null}<br /><small>{o.days != null ? `Até ${o.days} dias úteis` : 'Prazo a combinar'}</small></span>
                <b>{brlLocal(o.priceCents)}</b>
              </div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
