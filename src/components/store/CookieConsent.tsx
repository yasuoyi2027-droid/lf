'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { setConsent } from './pixel';
import { PixelLoader, useConsent } from './PixelLoader';

/**
 * LGPD notice: nothing third-party loads until the visitor accepts. The pixel ids now come from the integrations
 * (/admin/marketing/) through /api/track/config/; the old `tracking` prop is ignored (kept so older layouts still compile).
 */
export function CookieConsent({ utmify = false, privacyHref = null }: { tracking?: unknown; utmify?: boolean; privacyHref?: string | null } = {}) {
  const consent = useConsent();
  const [ready, setReady] = useState(false);
  useEffect(() => { const t = setTimeout(() => setReady(true), 1200); return () => clearTimeout(t); }, []);
  // UTMify link decorator: third-party script, so it also waits for the visitor's "Aceitar" (LGPD).
  useEffect(() => {
    if (!utmify || consent !== 'accepted' || document.getElementById('utmify-utms')) return;
    const s = document.createElement('script');
    s.id = 'utmify-utms'; s.async = true; s.src = 'https://cdn.utmify.com.br/scripts/utms/latest.js';
    s.setAttribute('data-utmify-prevent-xcod-sck', ''); s.setAttribute('data-utmify-prevent-subids', '');
    document.body.appendChild(s);
  }, [utmify, consent]);
  return (
    <>
      <AnimatePresence>
        {ready && consent === null && (
          <motion.div className="cookie" role="region" aria-label="Aviso de cookies"
            initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 80, opacity: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 28 }}>
            <span>Usamos cookies para melhorar sua visita e medir nossos anúncios.{privacyHref && <> <Link href={privacyHref}>Saiba mais</Link></>}</span>
            <div className="acts">
              <button className="no" onClick={() => setConsent('declined')}>Recusar</button>
              <button className="ok" onClick={() => setConsent('accepted')}>Aceitar</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <PixelLoader />
    </>
  );
}
