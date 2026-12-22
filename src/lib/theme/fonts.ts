// Google Fonts for the theme font option (Montserrat is already loaded by the root layout via next/font).
const WEIGHTS: Record<string, string> = {
  Lato: '300;400;700;900', 'Playfair Display': '400;500;600;700;800', Raleway: '300;400;500;600;700;800',
};
export const fontHref = (family: string) =>
  `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family).replace(/%20/g, '+')}:wght@${WEIGHTS[family] ?? '300;400;500;600;700;800'}&display=swap`;
export const fontStack = (family: string) => `'${family}', ui-sans-serif, system-ui, sans-serif`;
