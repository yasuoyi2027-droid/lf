import type { TemplateKey } from '@/lib/theme/schema';

/** Which form is open in the left panel. */
export type View =
  | { k: 'root' }
  | { k: 'section'; id: string }
  | { k: 'block'; id: string; blockId: string }
  | { k: 'announcement' } | { k: 'header' } | { k: 'footer' } | { k: 'whatsapp' } | { k: 'theme' }
  | { k: 'template'; t: TemplateKey }
  | { k: 'page'; id: number };

/** Which store page the preview shows. */
export type PageSel =
  | { kind: 'home' }
  | { kind: 'product'; handle: string; title: string }
  | { kind: 'collection'; path: string; title: string }
  | { kind: 'cart' }
  | { kind: 'contact' }
  | { kind: 'checkout' }
  | { kind: 'thanks' }
  | { kind: 'tracking' }
  | { kind: 'page'; id: number; handle: string; title: string };

export const pathOf = (p: PageSel) =>
  p.kind === 'product' ? `/produtos/${p.handle}/` : p.kind === 'collection' ? p.path : p.kind === 'contact' ? '/contato/' : p.kind === 'checkout' ? '/checkout/' : p.kind === 'thanks' ? '/pedido/exemplo/' : p.kind === 'tracking' ? '/rastreio/' : p.kind === 'page' ? `/${p.handle}/` : '/';

export const pageLabel = (p: PageSel) =>
  p.kind === 'home' ? 'Página inicial' : p.kind === 'product' ? `Produto: ${p.title}` : p.kind === 'collection' ? `Categoria: ${p.title}` : p.kind === 'cart' ? 'Carrinho' : p.kind === 'contact' ? 'Contato' : p.kind === 'checkout' ? 'Finalizar compra' : p.kind === 'thanks' ? 'Página de obrigado' : p.kind === 'tracking' ? 'Rastrear pedido' : p.title;
