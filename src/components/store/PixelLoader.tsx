'use client';
import { useEffect, useSyncExternalStore } from 'react';
import { pixel, readConsent, subscribeConsent, syncConsentCookie, trackEvent, type Consent } from './pixel';

const snapshot = (): Consent | null | 'pending' => readConsent();
const serverSnapshot = (): Consent | null | 'pending' => 'pending';

/** Current cookie answer: 'accepted' | 'declined' | null (not answered). 'pending' during SSR. */
export function useConsent() {
  return useSyncExternalStore(subscribeConsent, snapshot, serverSnapshot);
}

/**
 * Loads Meta / TikTok / Google tags after the visitor accepts cookies (ids from /api/track/config/, never tokens).
 * `pageView`: fires a PageView (browser + server copy) on mount — for pages outside the store layout (checkout, order page).
 */
export function PixelLoader({ pageView = false }: { pageView?: boolean }) {
  const consent = useConsent();
  useEffect(() => { syncConsentCookie(); }, []);
  useEffect(() => {
    if (consent === 'accepted') void pixel.init();
    else if (consent === 'declined') pixel.drop();
  }, [consent]);
  useEffect(() => { if (pageView) trackEvent('PageView'); }, [pageView]);
  return null;
}
