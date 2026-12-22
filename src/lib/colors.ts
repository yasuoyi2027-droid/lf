// Swatch colors of the store. Names are matched ignoring case and accents, so "MARFIM", "Marfim" and "verde agua" all work.
// `family` is the value used in the listing filter: "Rosa Claro" and "Rosa Seco" are both found under "Rosa".
type Entry = { hex: string; family?: string };
const TABLE: Record<string, Entry> = {
  'Preto': { hex: '#111111' }, 'Grafite': { hex: '#4a4a4d' }, 'Cinza': { hex: '#a5a7aa' }, 'Gelo': { hex: '#eef0f0' },
  'Branco': { hex: '#ffffff' }, 'Off White': { hex: '#f7f3e8' }, 'Marfim': { hex: '#f5efdc' }, 'Creme': { hex: '#f3e6c4' },
  'Palha': { hex: '#e3d3a2' }, 'Areia': { hex: '#cdb891' }, 'Nude': { hex: '#e6c3ad' },
  'Capuccino': { hex: '#a98467', family: 'Marrom' }, 'Marrom': { hex: '#7a5236' }, 'Café': { hex: '#55382a' }, 'Terra': { hex: '#b9603f' },
  'Amarelo': { hex: '#f8d230' }, 'Amarelo Claro': { hex: '#fbe98a', family: 'Amarelo' }, 'Amarelo Manteiga': { hex: '#f9eab0', family: 'Amarelo' },
  'Laranja': { hex: '#f58a1f' }, 'Coral': { hex: '#ff7f61' }, 'Salmão': { hex: '#f79a86' }, 'Vermelho': { hex: '#c9171e' }, 'Vinho': { hex: '#6b1a2c' },
  'Rosa': { hex: '#f08bb4' }, 'Rosa Claro': { hex: '#f8c9d8', family: 'Rosa' }, 'Rosa Bebe': { hex: '#f9d3de', family: 'Rosa' }, 'Rosa Seco': { hex: '#cf9a9a', family: 'Rosa' },
  'Rosê': { hex: '#e3b1a8', family: 'Rosa' }, 'Rosa Chicletes': { hex: '#ff6fae', family: 'Rosa' }, 'Pink': { hex: '#e91e7b' },
  'Uva': { hex: '#5b2a6e' }, 'Roxo': { hex: '#6d3aa0' }, 'Lilás': { hex: '#c9b1e4' },
  'Azul': { hex: '#2f5fc4' }, 'Azul Claro': { hex: '#a9cbea', family: 'Azul' }, 'Azul Bebe': { hex: '#c4def2', family: 'Azul' }, 'Azul Ciano': { hex: '#22b3d6', family: 'Azul' },
  'Azul Escuro': { hex: '#1c2c55', family: 'Azul' }, 'Azul Marinho': { hex: '#18233f', family: 'Azul' }, 'Azul Turquesa': { hex: '#2fbfb8', family: 'Azul' },
  'Jeans': { hex: '#6386ad' }, 'Jeans Claro': { hex: '#a7bfd8', family: 'Jeans' }, 'Jeans Escuro': { hex: '#2f4767', family: 'Jeans' },
  'Verde': { hex: '#2f9a55' }, 'Verde Claro': { hex: '#a8d8a0', family: 'Verde' }, 'Verde Menta': { hex: '#b5e3cd', family: 'Verde' }, 'Verde Água': { hex: '#97d9cd', family: 'Verde' },
  'Verde Militar': { hex: '#5a6239', family: 'Verde' },
};

const fold = (s: string) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase().replace(/\s+/g, ' ');
const BY_KEY = new Map(Object.entries(TABLE).map(([name, e]) => [fold(name), { name, ...e }]));

/** Every known color name -> hex. */
export const COLORS: Record<string, string> = Object.fromEntries(Object.entries(TABLE).map(([k, v]) => [k, v.hex]));

/** Filter value of a color ("MARFIM" -> "Marfim", "Rosa Claro" -> "Rosa"); null when not in the table. */
export const normColor = (v: string): string | null => { const e = BY_KEY.get(fold(v)); return e ? e.family ?? e.name : null; };
/** Swatch color (product page buttons, card bullets, filters). */
export const swatch = (v: string): string | null => BY_KEY.get(fold(v))?.hex ?? null;

const SIZE_ORDER = ['PP', 'PP/P', 'P', 'P/M', 'M', 'M/G', 'G', 'G/GG', 'GG', 'XG', 'G1', 'G2', 'G3', 'G4'];
/** Short size label: "Tam G/GG" -> "G/GG", "tam 42" -> "42", "Unico" -> "Único". Also the filter value. */
export const normSize = (v: string): string => {
  const s = String(v).trim().replace(/^tam(anho)?\.?\s+/i, '').replace(/\s+/g, ' ');
  if (/^[úu]nico$/i.test(s)) return 'Único';
  return /^[a-z0-9/]{1,5}$/i.test(s) ? s.toUpperCase() : s;
};
const sizeRank = (v: string): number => {
  const s = normSize(v);
  const i = SIZE_ORDER.indexOf(s);
  if (i >= 0) return i;
  const n = Number.parseFloat(s.replace(',', '.'));
  return Number.isFinite(n) ? 100 + n : s === 'Único' ? 90 : 1000;
};
/** PP, P, M, G, GG, then numbers, then anything else (by name). */
export const compareSizes = (a: string, b: string): number => sizeRank(a) - sizeRank(b) || a.localeCompare(b, 'pt');

export const isColorOption = (name: string) => /^cor/i.test(name);
export const isSizeOption = (name: string) => /^tam/i.test(name);
/** Option name shown to the customer. */
export const optionLabel = (name: string) => (isSizeOption(name) ? 'Tamanho' : name);
export const optionValueLabel = (optionName: string, value: string) => (isSizeOption(optionName) ? normSize(value) : value);

/** ["Tam G", "Branco"] -> "G / Branco" (cart, order, e-mails). */
export const variantLabel = (values: string[]) => values.map(v => (/^(tam(anho)?\.?\s|[úu]nico$)/i.test(v.trim()) ? normSize(v) : v)).join(' / ');

/** "PEÇA ÚNICA" / "conjuntos" -> "Peça única" / "Conjuntos" (category names come mixed from the import). */
export const tidyTitle = (t: string) => {
  const s = t === t.toUpperCase() ? t.toLowerCase() : t;
  return s.charAt(0).toUpperCase() + s.slice(1);
};

/** Button/price color: the theme's dark color as chosen, only deepened when white text would be hard to read on it (WCAG AA). */
export const actionColor = (hex: string) => (readableOn(hex, 'light', 'dark', 0.17) === 'dark' ? hex : `color-mix(in srgb, ${hex} 80%, #000)`);

/** Black or white-ish text for a given background, so a theme color never makes a label unreadable. */
export function readableOn(hex: string, dark = '#3d1029', light = '#ffffff', limit = 0.32): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return light;
  const [r, g, b] = [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16) / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > limit ? dark : light;
}

/** The color itself, or a darker version of it that white text can be read on (free color choices of the checkout). */
export function darkEnough(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return '#5a1f2d';
  let rgb = [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16));
  const toHex = () => '#' + rgb.map(c => Math.round(c).toString(16).padStart(2, '0')).join('');
  for (let i = 0; i < 40 && readableOn(toHex(), 'light', 'dark', 0.18) === 'light'; i++) rgb = rgb.map(c => c * 0.94);
  return toHex();
}
