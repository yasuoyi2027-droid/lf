import { publicTrackingConfig } from '@/lib/tracking/config';

// Public pixel ids for the browser loader (src/components/store/PixelLoader.tsx). Never tokens or secrets.
export async function GET() {
  try {
    return Response.json(await publicTrackingConfig(), { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    console.error('[tracking] config', e);
    return Response.json({ meta: null, tiktok: null, google: null }, { headers: { 'Cache-Control': 'no-store' } });
  }
}
