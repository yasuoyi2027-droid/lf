// ThemeDoc: the whole storefront look (global header/footer/colors + the ordered home sections), stored as JSON in
// settings 'theme.draft' / 'theme.published'. This module is shared by the server (render, save) and the editor (forms).
// No server-only imports here.

export type MenuItem = { title: string; url: string; children: MenuItem[] };
export type ImageRef = { url: string; width: number | null; height: number | null; focal?: Focal };
export type Focal = 'center' | 'top' | 'bottom' | 'left' | 'right';
export type Settings = Record<string, unknown>;
export type Block = { id: string; settings: Settings };
export type Section = { id: string; type: SectionType; visible: boolean; settings: Settings; blocks: Block[] };

export type AnnPhrase = { id: string; text: string; link: string };
export const ANN_ANIMATIONS = [
  { value: 'none', label: 'Parada' }, { value: 'fade', label: 'Aparecer' }, { value: 'up', label: 'Subir' }, { value: 'side', label: 'De lado' },
  { value: 'zoom', label: 'Crescer' }, { value: 'flip', label: 'Girar' }, { value: 'type', label: 'Digitando' }, { value: 'marquee', label: 'Letreiro' },
] as const;
export const ANN_EFFECTS = [{ value: 'none', label: 'Nenhum' }, { value: 'shine', label: 'Brilho' }, { value: 'pulse', label: 'Pulsar' }, { value: 'flow', label: 'Fundo vivo' }] as const;
export const ANN_SEPARATORS = { dot: '•', star: '✦', heart: '♥', bar: '|' } as const;
export const ANN_MAX = 10;
export type Announcement = {
  enabled: boolean; items: AnnPhrase[]; bg: string; /** second color: turns the background into a gradient ('' = one color) */ bg2: string; color: string; showInstagram: boolean;
  animation: (typeof ANN_ANIMATIONS)[number]['value']; effect: (typeof ANN_EFFECTS)[number]['value'];
  /** how long each phrase stays */ seconds: number; /** ticker */ speed: 'slow' | 'normal' | 'fast'; separator: keyof typeof ANN_SEPARATORS;
  size: 's' | 'm' | 'l'; uppercase: boolean; arrows: boolean; /** stays on screen when the page scrolls */ sticky: boolean;
};

export type ThemeGlobal = {
  logoUrl: string;
  faviconUrl: string;
  colors: { primary: string; primaryDark: string; background: string; accentPink: string };
  font: string;
  announcement: Announcement;
  header: { menu: MenuItem[] };
  footer: {
    menuTitle: string; menu: MenuItem[]; showContact: boolean; contactTitle: string; socialTitle: string; text: string;
    showPayments: boolean; legalText: string;
  };
  social: { instagram: string; facebook: string; tiktok: string; youtube: string };
  whatsappButton: boolean;
};

export type TemplateKey = 'product' | 'collection' | 'cart' | 'contact' | 'checkout' | 'thanks' | 'tracking';
/** Places where parts can be added besides the home page. */
export type AreaKey =
  | 'product.top' | 'product.side' | 'product.bottom' | 'collection.top' | 'collection.bottom' | 'cart.top' | 'cart.bottom'
  | 'checkout.top' | 'checkout.bottom' | 'thanks.bottom' | 'tracking.bottom' | 'contact.bottom';
/** Edits to institutional pages (Trocas, Perguntas frequentes…) waiting to be published, keyed by page id. */
export type PageEdit = { title: string; bodyHtml: string };
export type ThemeDoc = { version: 1; global: ThemeGlobal; home: Section[]; areas: Record<AreaKey, Section[]>; templates: Record<TemplateKey, Settings>; pages: Record<string, PageEdit> };

/* ---------------- field + section definitions (drive the editor forms) ---------------- */

export type FieldKind =
  | 'text' | 'textarea' | 'richtext' | 'image' | 'color' | 'toggle' | 'range' | 'segmented' | 'link' | 'collection' | 'products' | 'video' | 'icon' | 'datetime' | 'chips';

export type Field = {
  key: string;
  kind: FieldKind;
  label: string;
  help?: string;
  placeholder?: string;
  maxLength?: number;
  min?: number; max?: number; step?: number; unit?: string;
  options?: { value: string; label: string }[];
  /** image fields: recommended size, shown as a hint and used to warn about cropping */
  ideal?: { w: number; h: number };
  /** image fields: let the user choose which part of the image stays visible */
  focal?: boolean;
  when?: (s: Settings) => boolean;
  /** text fields that hold an Instagram profile: "@loja", "loja" or the full link all become https://www.instagram.com/loja/ */
  format?: 'instagram';
};

export const SECTION_TYPES = [
  'slideshow', 'services', 'product-carousel', 'collection-grid', 'image-with-text', 'rich-text', 'image-banner', 'video', 'instagram', 'newsletter', 'testimonials',
  'faq', 'countdown', 'marquee', 'notice', 'small-banner', 'benefits',
] as const;
/** Parts every product page has (name, price, reviews…): the owner changes their order and hides them, never adds or deletes. */
export const FIXED_TYPES = [
  'p-photos', 'p-title', 'p-rating', 'p-price', 'p-options', 'p-buy', 'p-pay', 'p-ship', 'p-trust', 'p-kit', 'p-cep',
  'p-desc', 'p-share', 'p-reviews', 'p-look', 'p-related', 'p-complements', 'p-seen',
] as const;
export type FixedType = (typeof FIXED_TYPES)[number];
export const isFixed = (t: string): t is FixedType => (FIXED_TYPES as readonly string[]).includes(t);
export type SectionType = (typeof SECTION_TYPES)[number] | FixedType;

export type SectionDef = {
  type: SectionType;
  name: string;
  description: string;
  fields: Field[];
  block?: { name: string; nameField?: string; fields: Field[]; max: number; addLabel: string };
  /** preset used when the section is added from the picker */
  preset: () => { settings: Settings; blocks: Settings[] };
  /** which settings key holds the visible title (tree label) */
  titleKey?: string;
};

/** Payment pictures of the product page (public/payment/icone). */
export const PAY_ICONS = [
  { value: 'visa', label: 'Visa' }, { value: 'mastercard', label: 'Mastercard' }, { value: 'hipercard', label: 'Hipercard' }, { value: 'elo', label: 'Elo' },
  { value: 'amex', label: 'American Express' }, { value: 'diners', label: 'Diners' }, { value: 'pix', label: 'Pix' }, { value: 'boleto', label: 'Boleto' },
];
export const REGIONS = [
  { key: 'N', label: 'Prazo para o Norte', states: 'AC AM AP PA RO RR TO' }, { key: 'NE', label: 'Prazo para o Nordeste', states: 'AL BA CE MA PB PE PI RN SE' },
  { key: 'CO', label: 'Prazo para o Centro-Oeste', states: 'DF GO MS MT' }, { key: 'SE', label: 'Prazo para o Sudeste', states: 'ES MG RJ SP' }, { key: 'S', label: 'Prazo para o Sul', states: 'PR RS SC' },
];

export const SERVICE_ICONS = [
  { value: 'shipping-circle', label: 'Entrega' },
  { value: 'credit-card-circle', label: 'Cartão' },
  { value: 'whatsapp-circle', label: 'WhatsApp' },
  { value: 'returns-circle', label: 'Troca' },
  { value: 'security-circle', label: 'Segurança' },
];

const tone = (help: string): Field => ({
  key: 'tone', kind: 'segmented', label: 'Fundo', help,
  options: [{ value: 'none', label: 'Sem fundo' }, { value: 'light', label: 'Claro' }, { value: 'brand', label: 'Cor da loja' }],
});

const smallTone: Field = {
  key: 'tone', kind: 'segmented', label: 'Cor do quadro',
  options: [{ value: 'light', label: 'Claro' }, { value: 'brand', label: 'Cor da loja' }, { value: 'success', label: 'Verde' }, { value: 'warning', label: 'Amarelo' }],
};

type FixedDef = { name: string; description: string; /** first one = where it starts */ zones: ('product.side' | 'product.bottom')[]; /** on/off key in templates.product; none = always there */ show?: string; /** its options in TEMPLATES.product */ keys: string[] };
const SIDE: FixedDef['zones'] = ['product.side'], BELOW: FixedDef['zones'] = ['product.bottom'];
export const FIXED: Record<FixedType, FixedDef> = {
  'p-photos': { name: 'Fotos', description: 'Muda de lugar no celular. No computador ficam sempre na esquerda.', zones: SIDE, keys: [] },
  'p-title': { name: 'Nome do produto', description: 'E o coração de favoritos', zones: SIDE, keys: [] },
  'p-rating': { name: 'Nota das avaliações', description: 'As estrelas pequenas. Só com avaliação aprovada.', zones: SIDE, keys: [] },
  'p-price': { name: 'Preço e parcelas', description: 'O preço vem do cadastro do produto', zones: SIDE, keys: [] },
  'p-options': { name: 'Cor, modelo e tamanho', description: 'E o guia de medidas', zones: SIDE, keys: ['showSizeGuide', 'sizeGuideLabel', 'sizeGuide'] },
  'p-buy': { name: 'Botão de comprar', description: 'Quantidade, botão e recado', zones: SIDE, keys: ['buyLabel', 'buyColor', 'note'] },
  'p-pay': { name: 'Formas de pagamento', description: 'As bandeiras', zones: ['product.side', 'product.bottom'], show: 'showPay', keys: ['showPay', 'payTitle', 'payIcons'] },
  'p-ship': { name: 'Frete com a cidade', description: 'Prazo e cidade da cliente', zones: ['product.side', 'product.bottom'], show: 'showShipBox', keys: ['showShipBox', 'shipIcon', 'shipTitle', 'shipDays', 'shipByRegion', ...REGIONS.map(r => `shipDays${r.key}`)] },
  'p-trust': { name: 'Garantias com ícones', description: 'Até quatro frases curtas', zones: ['product.side', 'product.bottom'], show: 'showTrust', keys: ['showTrust', ...[1, 2, 3, 4].flatMap(n => [`trust${n}`, `trustIcon${n}`])] },
  'p-kit': { name: 'Monte o seu kit', description: 'Só aparece em produto com promoção', zones: SIDE, show: 'showPromos', keys: ['showPromos'] },
  'p-cep': { name: 'Calcular frete pelo CEP', description: 'Campo para digitar o CEP', zones: SIDE, show: 'showShipping', keys: ['showShipping'] },
  'p-desc': { name: 'Descrição', description: 'Tecido, detalhes e medidas', zones: ['product.bottom', 'product.side'], keys: ['descriptionTitle', 'tidyDescription'] },
  'p-share': { name: 'Botões de compartilhar', description: 'Facebook, WhatsApp e Pinterest', zones: BELOW, show: 'showShare', keys: ['showShare'] },
  'p-reviews': { name: 'Avaliações das clientes', description: 'As aprovadas em Avaliações', zones: BELOW, show: 'showReviews', keys: ['showReviews'] },
  'p-look': { name: 'Compre o look', description: 'Só aparece em produto com look', zones: BELOW, show: 'showLook', keys: ['showLook', 'lookTitle'] },
  'p-related': { name: 'Produtos parecidos', description: 'Escolhidos pela loja', zones: BELOW, show: 'showRelated', keys: ['showRelated', 'relatedTitle'] },
  'p-complements': { name: 'Sugestões para combinar', description: 'Escolhidas pela loja', zones: BELOW, show: 'showComplements', keys: ['showComplements', 'complementsTitle'] },
  'p-seen': { name: 'Vistos por último', description: 'O que a cliente já olhou', zones: BELOW, show: 'showSeen', keys: ['showSeen'] },
};
export const fixedFields = (t: FixedType): Field[] => TEMPLATES.product.fields.filter(f => FIXED[t].keys.includes(f.key));
export const fixedShown = (d: ThemeDoc, t: FixedType) => { const k = FIXED[t].show; return !k || d.templates.product[k] === true; };
/** Every fixed part is on the page exactly once: a missing one goes back after the part it usually follows. */
function withFixed(areas: Record<AreaKey, Section[]>) {
  const last: Partial<Record<AreaKey, string>> = {};
  for (const t of FIXED_TYPES) {
    const zone = FIXED[t].zones[0];
    if (!areas['product.side'].some(s => s.type === t) && !areas['product.bottom'].some(s => s.type === t)) {
      const at = areas[zone].findIndex(s => s.type === last[zone]) + 1;
      areas[zone].splice(at, 0, { id: t, type: t, visible: true, settings: {}, blocks: [] });
    }
    last[zone] = t;
  }
  return areas;
}

export const SECTIONS: Record<SectionType, SectionDef> = {
  ...(Object.fromEntries(FIXED_TYPES.map(t => [t, { type: t, name: FIXED[t].name, description: FIXED[t].description, fields: [], preset: () => ({ settings: {}, blocks: [] }) }])) as unknown as Record<FixedType, SectionDef>),
  slideshow: {
    type: 'slideshow', name: 'Carrossel de banners', description: 'Banners grandes que passam sozinhos no topo da página. Ideal para campanhas e lançamentos.',
    fields: [
      { key: 'autoplay', kind: 'toggle', label: 'Passar sozinho', help: 'Os banners trocam automaticamente. Para quando a cliente passa o mouse.' },
      { key: 'speed', kind: 'range', label: 'Tempo de cada banner', min: 3, max: 10, step: 1, unit: 's', help: 'Quanto tempo cada banner fica na tela antes de trocar.', when: s => s.autoplay !== false },
    ],
    block: {
      name: 'Banner', nameField: 'alt', max: 20, addLabel: 'Adicionar banner',
      fields: [
        { key: 'image', kind: 'image', label: 'Imagem para computador', ideal: { w: 1580, h: 450 }, help: 'Tamanho ideal: 1580 × 450 px (bem largo).' },
        { key: 'mobileImage', kind: 'image', label: 'Imagem para celular', ideal: { w: 1024, h: 1280 }, help: 'Tamanho ideal: 1024 × 1280 px (em pé). Sem ela, o celular mostra a do computador.' },
        { key: 'link', kind: 'link', label: 'Link do banner', help: 'Para onde a cliente vai ao tocar no banner. Pode deixar vazio.' },
        { key: 'mobileSame', kind: 'toggle', label: 'Mesmo link no celular', help: 'Desligue para usar outro link (ou nenhum) no celular.' },
        { key: 'mobileLink', kind: 'link', label: 'Link no celular', help: 'Vazio = o banner não leva a lugar nenhum no celular.', when: s => s.mobileSame !== true },
        { key: 'alt', kind: 'text', label: 'Descrição da imagem', maxLength: 120, placeholder: 'Ex.: Coleção de verão', help: 'Ajuda no Google e para quem usa leitor de tela.' },
      ],
    },
    preset: () => ({ settings: { autoplay: true, speed: 5 }, blocks: [{ image: null, mobileImage: null, link: '', mobileSame: true, mobileLink: '', alt: 'Novo banner' }] }),
  },
  services: {
    type: 'services', name: 'Vantagens da loja', description: 'Faixa com ícones: frete, parcelamento, troca, atendimento…',
    fields: [],
    block: {
      name: 'Vantagem', nameField: 'title', max: 6, addLabel: 'Adicionar vantagem',
      fields: [
        { key: 'icon', kind: 'icon', label: 'Ícone' },
        { key: 'title', kind: 'text', label: 'Título', maxLength: 60, placeholder: 'Ex.: Frete grátis' },
        { key: 'description', kind: 'text', label: 'Texto', maxLength: 120, placeholder: 'Ex.: Acima de R$ 299' },
      ],
    },
    preset: () => ({
      settings: {}, blocks: [
        { icon: 'shipping-circle', title: 'Enviamos para todo o Brasil', description: 'Receba em casa com rastreio' },
        { icon: 'credit-card-circle', title: 'Pague com Pix', description: 'Aprovação em poucos minutos' },
        { icon: 'returns-circle', title: 'Troca fácil', description: 'Primeira troca por nossa conta' },
      ],
    }),
  },
  'product-carousel': {
    type: 'product-carousel', name: 'Vitrine de produtos', titleKey: 'title', description: 'Uma fileira de produtos com setas: de uma coleção, escolhidos a dedo, lançamentos ou promoções.',
    fields: [
      { key: 'title', kind: 'text', label: 'Título', maxLength: 80, placeholder: 'Ex.: Destaques da semana' },
      {
        key: 'source', kind: 'segmented', label: 'Quais produtos mostrar', help: 'Lançamentos e Promoções se atualizam sozinhos.',
        options: [{ value: 'collection', label: 'Coleção' }, { value: 'manual', label: 'Escolher' }, { value: 'newest', label: 'Lançamentos' }, { value: 'sale', label: 'Promoções' }],
      },
      { key: 'collectionId', kind: 'collection', label: 'Coleção', help: 'Os produtos aparecem na ordem da coleção.', when: s => s.source === 'collection' },
      { key: 'productIds', kind: 'products', label: 'Produtos', help: 'Arraste para mudar a ordem.', when: s => s.source === 'manual' },
      { key: 'limit', kind: 'range', label: 'Quantidade de produtos', min: 4, max: 24, step: 1, help: 'Máximo de produtos na vitrine.', when: s => s.source !== 'manual' },
    ],
    preset: () => ({ settings: { title: 'Lançamentos', source: 'newest', collectionId: null, productIds: [], limit: 12 }, blocks: [] }),
  },
  'collection-grid': {
    type: 'collection-grid', name: 'Categorias em destaque', titleKey: 'title', description: 'Quadros com foto que levam para as coleções. Ótimo logo abaixo do banner.',
    fields: [
      { key: 'title', kind: 'text', label: 'Título', maxLength: 80, placeholder: 'Ex.: Compre por categoria' },
      { key: 'columns', kind: 'segmented', label: 'Quadros por linha (computador)', options: [{ value: '2', label: '2' }, { value: '3', label: '3' }, { value: '4', label: '4' }], help: 'No celular aparecem 2 por linha.' },
    ],
    block: {
      name: 'Categoria', nameField: 'label', max: 12, addLabel: 'Adicionar categoria',
      fields: [
        { key: 'collectionId', kind: 'collection', label: 'Coleção' },
        { key: 'image', kind: 'image', label: 'Foto', ideal: { w: 800, h: 1000 }, focal: true, help: 'Opcional. Sem foto, usamos a capa da coleção ou o primeiro produto.' },
        { key: 'label', kind: 'text', label: 'Nome no quadro', maxLength: 60, help: 'Opcional. Vazio = nome da coleção.' },
      ],
    },
    preset: () => ({ settings: { title: 'Compre por categoria', columns: '4' }, blocks: [] }),
  },
  'image-with-text': {
    type: 'image-with-text', name: 'Imagem com texto', titleKey: 'heading', description: 'Uma foto ao lado de um texto e um botão. Conte a história da marca ou destaque uma coleção.',
    fields: [
      { key: 'image', kind: 'image', label: 'Imagem', ideal: { w: 1000, h: 1000 }, focal: true },
      { key: 'imagePosition', kind: 'segmented', label: 'Lado da imagem', options: [{ value: 'left', label: 'Esquerda' }, { value: 'right', label: 'Direita' }], help: 'No celular a imagem fica sempre em cima.' },
      { key: 'heading', kind: 'text', label: 'Título', maxLength: 100 },
      { key: 'text', kind: 'richtext', label: 'Texto' },
      { key: 'buttonLabel', kind: 'text', label: 'Texto do botão', maxLength: 40, help: 'Vazio = sem botão.' },
      { key: 'buttonLink', kind: 'link', label: 'Link do botão', when: s => !!s.buttonLabel },
      tone('Cor do fundo atrás do texto.'),
    ],
    preset: () => ({ settings: { image: null, imagePosition: 'left', heading: 'Feita para você', text: '<p>Conte aqui a história da marca, o cuidado com cada peça ou o que torna esta coleção especial.</p>', buttonLabel: 'Ver produtos', buttonLink: '/produtos/', tone: 'light' }, blocks: [] }),
  },
  'rich-text': {
    type: 'rich-text', name: 'Texto', titleKey: 'heading', description: 'Um título e um parágrafo. Para avisos, recados ou apresentar a loja.',
    fields: [
      { key: 'heading', kind: 'text', label: 'Título', maxLength: 100 },
      { key: 'text', kind: 'richtext', label: 'Texto' },
      { key: 'align', kind: 'segmented', label: 'Alinhamento', options: [{ value: 'left', label: 'Esquerda' }, { value: 'center', label: 'Centro' }] },
      { key: 'buttonLabel', kind: 'text', label: 'Texto do botão', maxLength: 40, help: 'Vazio = sem botão.' },
      { key: 'buttonLink', kind: 'link', label: 'Link do botão', when: s => !!s.buttonLabel },
      tone('Destaque a seção com uma cor de fundo.'),
    ],
    preset: () => ({ settings: { heading: 'Bem-vinda à nossa loja', text: '<p>Peças escolhidas com carinho, entregues em todo o Brasil.</p>', align: 'center', buttonLabel: '', buttonLink: '', tone: 'none' }, blocks: [] }),
  },
  'image-banner': {
    type: 'image-banner', name: 'Banner único', titleKey: 'heading', description: 'Uma imagem larga, com texto e botão opcionais por cima.',
    fields: [
      { key: 'image', kind: 'image', label: 'Imagem para computador', ideal: { w: 1580, h: 600 }, focal: true },
      { key: 'mobileImage', kind: 'image', label: 'Imagem para celular', ideal: { w: 1024, h: 1280 }, focal: true, help: 'Opcional. Sem ela, o celular usa a do computador.' },
      { key: 'link', kind: 'link', label: 'Link da imagem', help: 'Opcional. Toda a imagem vira um link.' },
      { key: 'alt', kind: 'text', label: 'Descrição da imagem', maxLength: 120 },
      { key: 'heading', kind: 'text', label: 'Título por cima', maxLength: 100, help: 'Opcional.' },
      { key: 'text', kind: 'textarea', label: 'Texto por cima', maxLength: 240, help: 'Opcional.' },
      { key: 'buttonLabel', kind: 'text', label: 'Texto do botão', maxLength: 40, help: 'Opcional. Usa o link da imagem.' },
      { key: 'textColor', kind: 'color', label: 'Cor do texto', when: s => !!(s.heading || s.text || s.buttonLabel) },
      { key: 'overlay', kind: 'range', label: 'Escurecer a imagem', min: 0, max: 70, step: 5, unit: '%', help: 'Deixa o texto mais fácil de ler.', when: s => !!(s.heading || s.text || s.buttonLabel) },
    ],
    preset: () => ({ settings: { image: null, mobileImage: null, link: '', alt: '', heading: 'Nova coleção', text: 'Peças que acabaram de chegar.', buttonLabel: 'Conferir', textColor: '#ffffff', overlay: 20 }, blocks: [] }),
  },
  video: {
    type: 'video', name: 'Vídeo', titleKey: 'title', description: 'Um vídeo do YouTube: desfile, bastidores, provador…',
    fields: [
      { key: 'title', kind: 'text', label: 'Título', maxLength: 100, help: 'Opcional.' },
      { key: 'url', kind: 'video', label: 'Link do YouTube', placeholder: 'https://www.youtube.com/watch?v=…', help: 'Cole o link do vídeo. Ele só carrega quando a cliente toca em "play", então não deixa a loja lenta.' },
    ],
    preset: () => ({ settings: { title: '', url: '' }, blocks: [] }),
  },
  instagram: {
    type: 'instagram', name: 'Instagram', description: 'Convite para seguir a loja no Instagram.',
    fields: [
      { key: 'url', kind: 'text', format: 'instagram', label: 'Link do perfil', placeholder: 'https://instagram.com/sua_loja ou @sua_loja', maxLength: 200, help: 'O nome do perfil aparece em destaque.' },
      { key: 'title', kind: 'text', label: 'Frase', maxLength: 80 },
      { key: 'buttonLabel', kind: 'text', label: 'Texto do botão', maxLength: 30 },
    ],
    preset: () => ({ settings: { url: '', title: 'Estamos no instagram', buttonLabel: 'SIGA-NOS' }, blocks: [] }),
  },
  newsletter: {
    type: 'newsletter', name: 'Newsletter', titleKey: 'title', description: 'Campo para a cliente deixar o e-mail e receber promoções.',
    fields: [
      { key: 'label', kind: 'text', label: 'Chamada pequena', maxLength: 40 },
      { key: 'title', kind: 'text', label: 'Título', maxLength: 100 },
      { key: 'text', kind: 'textarea', label: 'Texto', maxLength: 300 },
    ],
    preset: () => ({ settings: { label: 'Newsletter', title: 'Receba todas as promoções', text: 'Quer receber nossas ofertas? Cadastre-se e comece a recebê-las!' }, blocks: [] }),
  },
  testimonials: {
    type: 'testimonials', name: 'Avaliações de clientes', titleKey: 'title', description: 'Mostra as avaliações aprovadas das clientes. Passa confiança.',
    fields: [
      { key: 'title', kind: 'text', label: 'Título', maxLength: 80 },
      { key: 'minRating', kind: 'segmented', label: 'Mostrar avaliações com', options: [{ value: '5', label: '5 estrelas' }, { value: '4', label: '4 ou mais' }, { value: '1', label: 'Todas' }] },
      { key: 'limit', kind: 'range', label: 'Quantidade', min: 3, max: 12, step: 1, help: 'Só aparecem avaliações aprovadas em Avaliações.' },
    ],
    preset: () => ({ settings: { title: 'Quem comprou, amou', minRating: '4', limit: 8 }, blocks: [] }),
  },
  faq: {
    type: 'faq', name: 'Perguntas e respostas', titleKey: 'title', description: 'Lista de dúvidas que abrem ao tocar. Tira a dúvida na hora e ajuda a vender.',
    fields: [{ key: 'title', kind: 'text', label: 'Título', maxLength: 80 }],
    block: {
      name: 'Pergunta', nameField: 'q', max: 20, addLabel: 'Adicionar pergunta',
      fields: [
        { key: 'q', kind: 'text', label: 'Pergunta', maxLength: 140, placeholder: 'Ex.: Como escolho meu tamanho?' },
        { key: 'a', kind: 'textarea', label: 'Resposta', maxLength: 800 },
      ],
    },
    preset: () => ({ settings: { title: 'Ficou com alguma dúvida?' }, blocks: [
      { q: 'Como escolho meu tamanho?', a: 'As medidas de cada peça estão na descrição do produto. Compare com uma roupa sua que veste bem.' },
      { q: 'Como acompanho meu pedido?', a: 'Entre em Rastrear pedido, no fim da página, e coloque o número do pedido e o seu e-mail.' },
    ] }),
  },
  countdown: {
    type: 'countdown', name: 'Contagem regressiva', titleKey: 'title', description: 'Relógio até o fim de uma promoção de verdade. Some sozinho quando o prazo acaba.',
    fields: [
      { key: 'title', kind: 'text', label: 'Frase', maxLength: 80, placeholder: 'Ex.: A promoção acaba em' },
      { key: 'endsAt', kind: 'datetime', label: 'Acaba em', help: 'Dia e hora de Brasília. Depois disso o relógio some da loja.' },
      { key: 'buttonLabel', kind: 'text', label: 'Texto do botão', maxLength: 30, help: 'Vazio = sem botão.' },
      { key: 'buttonLink', kind: 'link', label: 'Link do botão', when: s => !!s.buttonLabel },
      smallTone,
    ],
    preset: () => ({ settings: { title: 'A promoção acaba em', endsAt: '', buttonLabel: '', buttonLink: '', tone: 'brand' }, blocks: [] }),
  },
  marquee: {
    type: 'marquee', name: 'Letreiro', titleKey: 'text', description: 'Frase que passa andando pela tela: frete grátis, novidades, cupom…',
    fields: [
      { key: 'text', kind: 'text', label: 'Frase', maxLength: 120, placeholder: 'Ex.: Frete grátis para todo o Brasil' },
      { key: 'link', kind: 'link', label: 'Link', help: 'Opcional.' },
      { key: 'speed', kind: 'segmented', label: 'Velocidade', options: [{ value: 'slow', label: 'Devagar' }, { value: 'normal', label: 'Normal' }, { value: 'fast', label: 'Rápido' }] },
      smallTone,
    ],
    preset: () => ({ settings: { text: 'Frete grátis para todo o Brasil', link: '', speed: 'normal', tone: 'brand' }, blocks: [] }),
  },
  notice: {
    type: 'notice', name: 'Aviso', titleKey: 'title', description: 'Quadro pequeno com ícone, título e uma frase.',
    fields: [
      { key: 'icon', kind: 'icon', label: 'Ícone' },
      { key: 'title', kind: 'text', label: 'Título', maxLength: 80 },
      { key: 'text', kind: 'textarea', label: 'Texto', maxLength: 300 },
      smallTone,
    ],
    preset: () => ({ settings: { icon: 'shipping-circle', title: 'Frete grátis', text: 'Entregamos em todo o Brasil sem custo de envio.', tone: 'light' }, blocks: [] }),
  },
  'small-banner': {
    type: 'small-banner', name: 'Banner pequeno', titleKey: 'alt', description: 'Uma imagem que ocupa a largura do espaço, com link se você quiser.',
    fields: [
      { key: 'image', kind: 'image', label: 'Imagem', ideal: { w: 1000, h: 400 } },
      { key: 'link', kind: 'link', label: 'Link', help: 'Opcional.' },
      { key: 'alt', kind: 'text', label: 'Descrição da imagem', maxLength: 120 },
    ],
    preset: () => ({ settings: { image: null, link: '', alt: '' }, blocks: [] }),
  },
  benefits: {
    type: 'benefits', name: 'Selos de confiança', titleKey: 'title', description: 'Lista curta com ícones: compra segura, troca, entrega. Passa confiança na hora de pagar.',
    fields: [{ key: 'title', kind: 'text', label: 'Título', maxLength: 60, help: 'Opcional.' }],
    block: {
      name: 'Selo', nameField: 'title', max: 6, addLabel: 'Adicionar selo',
      fields: [
        { key: 'icon', kind: 'icon', label: 'Ícone' },
        { key: 'title', kind: 'text', label: 'Título', maxLength: 60 },
        { key: 'description', kind: 'text', label: 'Texto', maxLength: 120, help: 'Opcional.' },
      ],
    },
    preset: () => ({ settings: { title: '' }, blocks: [
      { icon: 'security-circle', title: 'Compra segura', description: 'Seus dados protegidos' },
      { icon: 'shipping-circle', title: 'Frete grátis', description: 'Para todo o Brasil' },
      { icon: 'returns-circle', title: '7 dias para devolver', description: 'Depois de receber' },
    ] }),
  },
};

/* ---------------- areas: where parts can be added on each page ---------------- */

const SMALL: SectionType[] = ['notice', 'benefits', 'small-banner', 'countdown', 'faq', 'marquee'];
const BIG: SectionType[] = SECTION_TYPES.filter(t => t !== 'notice' && t !== 'small-banner' && t !== 'benefits');
export const HOME_TYPES = BIG;

export type AreaDef = { template: TemplateKey; name: string; help: string; types: SectionType[] };
export const AREAS: Record<AreaKey, AreaDef> = {
  'product.top': { template: 'product', name: 'Em cima do produto', help: 'Aparece em todos os produtos.', types: BIG },
  'product.side': { template: 'product', name: 'Do lado da foto', help: 'No celular vem junto com as fotos. Use as setas ou arraste pelos pontinhos.', types: SMALL },
  'product.bottom': { template: 'product', name: 'Embaixo, na largura toda', help: 'Use as setas ou arraste pelos pontinhos.', types: BIG },
  'collection.top': { template: 'collection', name: 'Em cima da lista', help: 'Aparece em todas as categorias.', types: BIG },
  'collection.bottom': { template: 'collection', name: 'Embaixo da lista', help: 'Aparece em todas as categorias.', types: BIG },
  'cart.top': { template: 'cart', name: 'Em cima das peças', help: '', types: SMALL },
  'cart.bottom': { template: 'cart', name: 'Embaixo das peças', help: '', types: SMALL },
  'checkout.top': { template: 'checkout', name: 'No topo da finalização', help: '', types: SMALL },
  'checkout.bottom': { template: 'checkout', name: 'Embaixo do resumo do pedido', help: 'No celular fica no fim da página.', types: SMALL },
  'thanks.bottom': { template: 'thanks', name: 'No fim da página', help: '', types: SMALL },
  'tracking.bottom': { template: 'tracking', name: 'Embaixo do rastreio', help: '', types: BIG },
  'contact.bottom': { template: 'contact', name: 'Embaixo do contato', help: '', types: BIG },
};
export const AREA_KEYS = Object.keys(AREAS) as AreaKey[];

/** 'home' or one of the areas: the editor treats every list of parts the same way. */
export type ListKey = 'home' | AreaKey;
export const listOf = (d: ThemeDoc, k: ListKey): Section[] => (k === 'home' ? d.home : d.areas[k]);
export const withList = (d: ThemeDoc, k: ListKey, list: Section[]): ThemeDoc => (k === 'home' ? { ...d, home: list } : { ...d, areas: { ...d.areas, [k]: list } });
export function findSection(d: ThemeDoc, id: string): { key: ListKey; index: number; section: Section } | null {
  for (const key of ['home', ...AREA_KEYS] as ListKey[]) {
    const index = listOf(d, key).findIndex(s => s.id === id);
    if (index >= 0) return { key, index, section: listOf(d, key)[index] };
  }
  return null;
}
/** Changes one part wherever it is; returning null removes it. */
export function mapSection(d: ThemeDoc, id: string, fn: (s: Section) => Section | null): ThemeDoc {
  const f = findSection(d, id);
  if (!f) return d;
  return withList(d, f.key, listOf(d, f.key).flatMap(s => (s.id === id ? fn(s) ?? [] : s)));
}
export const allSections = (d: ThemeDoc): Section[] => [...d.home, ...AREA_KEYS.flatMap(k => d.areas[k])];

/* ---------------- page templates (product, category, cart, contact) ---------------- */

export type TemplateDef = { key: TemplateKey; name: string; description: string; fields: Field[]; defaults: Settings };

export const TEMPLATES: Record<TemplateKey, TemplateDef> = {
  product: {
    key: 'product', name: 'Página do produto', description: 'Vale para todos os produtos da loja.',
    fields: [
      { key: 'buyLabel', kind: 'text', label: 'Texto do botão de compra', maxLength: 30, placeholder: 'Comprar' },
      { key: 'buyColor', kind: 'color', label: 'Cor do botão de compra', help: 'Vazio = cor principal da loja.' },
      { key: 'showShipping', kind: 'toggle', label: 'Calculadora de frete', help: 'Campo para a cliente digitar o CEP e ver o frete.' },
      { key: 'showPay', kind: 'toggle', label: 'Formas de pagamento', help: 'As bandeiras embaixo do botão de comprar.' },
      { key: 'payTitle', kind: 'text', label: 'Título das formas de pagamento', maxLength: 40, when: s => s.showPay === true },
      { key: 'payIcons', kind: 'chips', label: 'Quais aparecem?', options: PAY_ICONS, help: 'Toque para marcar ou tirar. Só muda o desenho: o que a cliente pode usar fica em Configurações > Pagamentos.', when: s => s.showPay === true },
      { key: 'showShipBox', kind: 'toggle', label: 'Frete com a cidade da cliente', help: 'Mostra a cidade de quem está vendo, pela internet da pessoa. Se não der para saber, aparece “para todo o Brasil”.' },
      { key: 'shipIcon', kind: 'segmented', label: 'Ícone do frete', options: [{ value: 'correios', label: 'Correios' }, { value: 'truck', label: 'Caminhão' }], when: s => s.showShipBox === true },
      { key: 'shipTitle', kind: 'text', label: 'Título do frete', maxLength: 40, placeholder: 'Frete Grátis', help: 'Vazio = a loja escreve “Frete Grátis” quando ele é grátis.', when: s => s.showShipBox === true },
      { key: 'shipDays', kind: 'text', label: 'Prazo', maxLength: 50, placeholder: 'Envio de 2 a 5 dias', help: 'Vazio = usa o prazo do seu frete, em Configurações > Frete.', when: s => s.showShipBox === true },
      { key: 'shipByRegion', kind: 'toggle', label: 'Prazo diferente por região', help: 'O que ficar vazio usa o prazo de cima.', when: s => s.showShipBox === true },
      ...REGIONS.map(r => ({ key: `shipDays${r.key}`, kind: 'text' as const, label: r.label, maxLength: 50, placeholder: 'Ex.: Envio de 5 a 9 dias', when: (s: Settings) => s.showShipBox === true && s.shipByRegion === true })),
      { key: 'showTrust', kind: 'toggle', label: 'Garantias com ícones', help: 'Até quatro frases curtas, cada uma com o seu ícone. Frase vazia não aparece.' },
      ...[1, 2, 3, 4].flatMap(n => [
        { key: `trust${n}`, kind: 'text' as const, label: `Garantia ${n}`, maxLength: 50, when: (s: Settings) => s.showTrust === true },
        { key: `trustIcon${n}`, kind: 'icon' as const, label: `Ícone da garantia ${n}`, when: (s: Settings) => s.showTrust === true && !!s[`trust${n}`] },
      ]),
      { key: 'showPromos', kind: 'toggle', label: 'Quadro "Monte o seu kit"', help: 'Mostra "Leve 3 por…" embaixo do botão de comprar, com as peças para ela adicionar ali mesmo. Cada promoção se arruma em Ofertas.' },
      { key: 'note', kind: 'text', label: 'Recado embaixo do botão', maxLength: 140, help: 'Opcional. Ex.: Frete grátis para todo o Brasil.' },
      { key: 'showSizeGuide', kind: 'toggle', label: 'Guia de medidas', help: 'Um link perto dos tamanhos que abre a sua tabela de medidas.' },
      { key: 'sizeGuideLabel', kind: 'text', label: 'Texto do link', maxLength: 40, when: s => s.showSizeGuide === true },
      { key: 'sizeGuide', kind: 'richtext', label: 'Tabela e explicação', when: s => s.showSizeGuide === true },
      { key: 'descriptionTitle', kind: 'text', label: 'Título da descrição', maxLength: 40 },
      { key: 'tidyDescription', kind: 'toggle', label: 'Organizar a descrição sozinha', help: 'Mostra tecido, detalhes e medidas numa ficha limpa, sem as saudações do texto. Desligado, a descrição aparece como foi escrita.' },
      { key: 'showShare', kind: 'toggle', label: 'Botões de compartilhar', help: 'Facebook, WhatsApp e Pinterest, embaixo da descrição.' },
      { key: 'showReviews', kind: 'toggle', label: 'Avaliações das clientes' },
      { key: 'showRelated', kind: 'toggle', label: 'Produtos parecidos' },
      { key: 'relatedTitle', kind: 'text', label: 'Título dos produtos parecidos', maxLength: 60, when: s => s.showRelated === true },
      { key: 'showComplements', kind: 'toggle', label: 'Sugestões para combinar' },
      { key: 'complementsTitle', kind: 'text', label: 'Título das sugestões', maxLength: 60, when: s => s.showComplements === true },
      { key: 'showLook', kind: 'toggle', label: 'Compre o look' },
      { key: 'lookTitle', kind: 'text', label: 'Título do look', maxLength: 60, when: s => s.showLook === true },
      { key: 'showSeen', kind: 'toggle', label: 'Vistos por último' },
    ],
    defaults: {
      buyLabel: 'Comprar', buyColor: '', showShipping: true, showTrust: false, trust1: 'Compra 100% segura', trust2: 'Troca fácil', trust3: 'Enviamos para todo o Brasil', trust4: '',
      trustIcon1: 'shipping-circle', trustIcon2: 'returns-circle', trustIcon3: 'security-circle', trustIcon4: 'whatsapp-circle',
      showPay: true, payTitle: 'Formas de pagamento', payIcons: ['visa', 'mastercard', 'hipercard', 'elo', 'amex', 'diners', 'pix'],
      showShipBox: true, shipIcon: 'correios', shipTitle: '', shipDays: '', shipByRegion: false, shipDaysN: '', shipDaysNE: '', shipDaysCO: '', shipDaysSE: '', shipDaysS: '',
      showPromos: true, showLook: true, lookTitle: 'Compre o look', showSeen: true, note: '', showSizeGuide: false, sizeGuideLabel: 'Guia de medidas', sizeGuide: '', descriptionTitle: 'Descrição', tidyDescription: true, showShare: true, showReviews: true, showRelated: true, relatedTitle: 'Produtos relacionados', showComplements: true, complementsTitle: 'Para comprar com esse produto',
    },
  },
  collection: {
    key: 'collection', name: 'Página de categoria', description: 'Vale para todas as categorias e para "Todos os produtos".',
    fields: [
      { key: 'colsDesktop', kind: 'segmented', label: 'Produtos por linha no computador', options: [{ value: '3', label: '3' }, { value: '4', label: '4' }, { value: '5', label: '5' }] },
      { key: 'colsMobile', kind: 'segmented', label: 'Produtos por linha no celular', options: [{ value: '1', label: '1' }, { value: '2', label: '2' }] },
      { key: 'showFilters', kind: 'toggle', label: 'Filtros (cor, tamanho, preço)', help: 'Coluna da esquerda no computador e botão "Filtrar" no celular.' },
      { key: 'showBanner', kind: 'toggle', label: 'Banner da coleção no topo', help: 'O banner de cada coleção é colocado em Produtos → Coleções. Quem não tem banner não muda.' },
      { key: 'coverAsBanner', kind: 'toggle', label: 'Sem banner? Usar a foto de capa', when: s => s.showBanner === true },
      { key: 'showDescription', kind: 'toggle', label: 'Texto da categoria no topo' },
      { key: 'showSubcats', kind: 'toggle', label: 'Atalhos para as subcategorias' },
      { key: 'titleAlign', kind: 'segmented', label: 'Posição do título', options: [{ value: 'center', label: 'Centro' }, { value: 'left', label: 'Esquerda' }] },
      { key: 'showSort', kind: 'toggle', label: 'Botão de ordenar', help: 'Menor preço, novidades, mais vendidos…' },
      { key: 'perPage', kind: 'range', label: 'Produtos antes do botão "Mostrar mais"', min: 8, max: 48, step: 4 },
      { key: 'moreLabel', kind: 'text', label: 'Texto do botão "Mostrar mais"', maxLength: 40 },
      { key: 'cardBuy', kind: 'toggle', label: 'Botões Comprar e Espiar no quadro do produto', help: 'Vale para todas as vitrines da loja.' },
      { key: 'cardBuyLabel', kind: 'text', label: 'Texto do botão do quadro', maxLength: 20, when: s => s.cardBuy === true },
      { key: 'cardInstallments', kind: 'toggle', label: 'Parcelas no quadro do produto' },
      { key: 'cardPromos', kind: 'toggle', label: 'Etiqueta da promoção no quadro', help: 'Ex.: "Leve 3 por…". Só aparece nas promoções em que você ligou a etiqueta, em Ofertas.' },
    ],
    defaults: {
      colsDesktop: '4', colsMobile: '2', showFilters: true, showBanner: true, coverAsBanner: false, showDescription: true, showSubcats: true, titleAlign: 'center',
      showSort: true, perPage: 12, moreLabel: 'Mostrar mais produtos', cardBuy: true, cardBuyLabel: 'Comprar', cardInstallments: true, cardPromos: true,
    },
  },
  cart: {
    key: 'cart', name: 'Carrinho', description: 'A gaveta que abre do lado ao comprar.',
    fields: [
      { key: 'title', kind: 'text', label: 'Título', maxLength: 40 },
      { key: 'emptyText', kind: 'text', label: 'Aviso de carrinho vazio', maxLength: 80 },
      { key: 'note', kind: 'text', label: 'Recado embaixo do total', maxLength: 120, help: 'Ex.: avise sobre frete grátis ou prazo.' },
      { key: 'checkoutLabel', kind: 'text', label: 'Texto do botão principal', maxLength: 30 },
      { key: 'checkoutColor', kind: 'color', label: 'Cor do botão principal', help: 'Vazio = cor principal da loja.' },
      { key: 'continueLabel', kind: 'text', label: 'Texto do link "continuar comprando"', maxLength: 40 },
      { key: 'emptyButton', kind: 'text', label: 'Botão do carrinho vazio', maxLength: 30, help: 'Vazio = sem botão.' },
      { key: 'emptyLink', kind: 'link', label: 'Para onde leva o botão', when: s => !!s.emptyButton },
      { key: 'showInstallments', kind: 'toggle', label: 'Mostrar as parcelas' },
      { key: 'showSavings', kind: 'toggle', label: 'Mostrar quanto a cliente economizou' },
    ],
    defaults: { title: 'Carrinho de Compras', emptyText: 'O carrinho de compras está vazio.', note: 'O frete é calculado na finalização da compra.', checkoutLabel: 'Finalizar compra', checkoutColor: '', continueLabel: 'Ver mais produtos', emptyButton: 'Ver as novidades', emptyLink: '/produtos/', showInstallments: true, showSavings: true },
  },
  contact: {
    key: 'contact', name: 'Página de contato', description: 'Telefone, e-mail e endereço vêm de Configurações.',
    fields: [
      { key: 'title', kind: 'text', label: 'Título', maxLength: 60 },
      { key: 'subtitle', kind: 'textarea', label: 'Frase embaixo do título', maxLength: 200 },
      { key: 'infoTitle', kind: 'text', label: 'Título do quadro de atendimento', maxLength: 40 },
      { key: 'showForm', kind: 'toggle', label: 'Formulário de mensagem', help: 'As mensagens chegam em Mensagens, no painel.' },
    ],
    defaults: { title: 'Contato', subtitle: '', infoTitle: 'Atendimento', showForm: true },
  },
  checkout: {
    key: 'checkout', name: 'Finalizar compra', description: 'Onde a cliente coloca os dados e paga.',
    fields: [
      { key: 'headerColor', kind: 'color', label: 'Cor do topo', help: 'Vazio = cor principal da loja.' },
      { key: 'showSeal', kind: 'toggle', label: 'Selo no topo' },
      { key: 'sealText', kind: 'text', label: 'Texto do selo', maxLength: 40, when: s => s.showSeal === true },
      { key: 'contactTitle', kind: 'text', label: 'Nome da etapa 1', maxLength: 24 },
      { key: 'shippingTitle', kind: 'text', label: 'Nome da etapa 2', maxLength: 24 },
      { key: 'paymentTitle', kind: 'text', label: 'Nome da etapa 3', maxLength: 24 },
      { key: 'nextLabel', kind: 'text', label: 'Botão da etapa 1', maxLength: 30 },
      { key: 'toPaymentLabel', kind: 'text', label: 'Botão da etapa 2', maxLength: 30 },
      { key: 'payLabel', kind: 'text', label: 'Botão de pagar', maxLength: 24, help: 'O valor aparece logo depois. Ex.: "Pagar" vira "Pagar R$ 149,90".' },
      { key: 'payColor', kind: 'color', label: 'Cor dos botões', help: 'Vazio = cor da loja. Muita loja usa verde aqui.' },
      { key: 'summaryTitle', kind: 'text', label: 'Título do resumo', maxLength: 40 },
      { key: 'showCoupon', kind: 'toggle', label: 'Campo de cupom' },
      { key: 'showBar', kind: 'toggle', label: 'Barra de prêmios', help: 'A mesma do carrinho (Ofertas → Barra).' },
      { key: 'showSavings', kind: 'toggle', label: 'Mostrar quanto a cliente economizou' },
      { key: 'newsletterLabel', kind: 'textarea', label: 'Frase da caixinha de novidades', maxLength: 160 },
      { key: 'policyText', kind: 'textarea', label: 'Frase embaixo do botão de pagar', maxLength: 200 },
      { key: 'showBrands', kind: 'toggle', label: 'Bandeiras de pagamento no rodapé' },
      { key: 'footerText', kind: 'text', label: 'Frase do rodapé', maxLength: 80 },
    ],
    defaults: {
      headerColor: '', showSeal: true, sealText: 'Compra 100% segura', contactTitle: 'Contato', shippingTitle: 'Entrega', paymentTitle: 'Pagamento',
      nextLabel: 'Continuar', toPaymentLabel: 'Ir para o pagamento', payLabel: 'Pagar', payColor: '', summaryTitle: 'Resumo do pedido', showCoupon: true, showBar: true, showSavings: true,
      newsletterLabel: 'Quero receber novidades, promoções e lembrete do meu carrinho por e-mail',
      policyText: 'Ao finalizar, você concorda com nossas políticas de troca e privacidade.', showBrands: true, footerText: 'Pagamento 100% seguro e criptografado',
    },
  },
  thanks: {
    key: 'thanks', name: 'Página de obrigado', description: 'Aparece depois da compra. O cupom de presente fica em Ofertas.',
    fields: [
      { key: 'paidTitle', kind: 'text', label: 'Título quando está pago', maxLength: 60, help: 'Escreva {nome} onde entra o nome da cliente.' },
      { key: 'paidText', kind: 'textarea', label: 'Texto quando está pago', maxLength: 200, help: '{email} vira o e-mail da cliente.' },
      { key: 'approvedText', kind: 'text', label: 'Frase do quadro "Pagamento aprovado!"', maxLength: 100 },
      { key: 'pendingTitle', kind: 'text', label: 'Título esperando o pagamento', maxLength: 60 },
      { key: 'pendingText', kind: 'textarea', label: 'Texto esperando o pagamento', maxLength: 200 },
      { key: 'showHelp', kind: 'toggle', label: 'Botão de ajuda no WhatsApp', help: 'Não aparece enquanto o Pix espera o pagamento, para a cliente só pagar.' },
      { key: 'helpLabel', kind: 'text', label: 'Texto do botão de ajuda', maxLength: 60, when: s => s.showHelp === true },
      { key: 'continueLabel', kind: 'text', label: 'Texto do link para voltar à loja (aparece depois de pago)', maxLength: 40 },
    ],
    defaults: {
      paidTitle: 'Obrigada, {nome}! 🎉', paidText: 'Enviamos os detalhes para {email}.', approvedText: 'Já estamos separando seu pedido com carinho.',
      pendingTitle: 'Falta pouco, {nome}!', pendingText: 'Finalize o pagamento para confirmarmos seu pedido.', showHelp: true,
      helpLabel: 'Precisa de ajuda? Chama no WhatsApp', continueLabel: 'Continuar comprando',
    },
  },
  tracking: {
    key: 'tracking', name: 'Rastrear pedido', description: 'Onde a cliente acompanha a entrega (/rastreio/).',
    fields: [
      { key: 'title', kind: 'text', label: 'Título', maxLength: 60 },
      { key: 'subtitle', kind: 'textarea', label: 'Frase embaixo do título', maxLength: 200 },
      { key: 'byCode', kind: 'toggle', label: 'Buscar também pelo código de rastreio', help: 'Desligado = só número do pedido e e-mail.' },
      { key: 'buttonLabel', kind: 'text', label: 'Texto do botão', maxLength: 30 },
      { key: 'help', kind: 'text', label: 'Dica embaixo do botão', maxLength: 120 },
      { key: 's1', kind: 'text', label: 'Etapa 1', maxLength: 40 }, { key: 'h1', kind: 'text', label: 'Explicação da etapa 1', maxLength: 120 },
      { key: 's2', kind: 'text', label: 'Etapa 2', maxLength: 40 }, { key: 'h2', kind: 'text', label: 'Explicação da etapa 2', maxLength: 120 },
      { key: 's3', kind: 'text', label: 'Etapa 3', maxLength: 40 }, { key: 'h3', kind: 'text', label: 'Explicação da etapa 3', maxLength: 120 },
      { key: 's4', kind: 'text', label: 'Etapa 4', maxLength: 40 }, { key: 'h4', kind: 'text', label: 'Explicação da etapa 4', maxLength: 120, help: 'Vazio = "Postado com" e o nome da transportadora.' },
      { key: 's5', kind: 'text', label: 'Etapa 5', maxLength: 40 }, { key: 'h5', kind: 'text', label: 'Explicação da etapa 5', maxLength: 120 },
      { key: 's6', kind: 'text', label: 'Etapa 6', maxLength: 40 }, { key: 'h6', kind: 'text', label: 'Explicação da etapa 6', maxLength: 120 },
      { key: 'showItems', kind: 'toggle', label: 'Mostrar as peças do pedido' },
      { key: 'contactLabel', kind: 'text', label: 'Link quando não encontra o pedido', maxLength: 50 },
    ],
    defaults: {
      title: 'Rastrear pedido', subtitle: 'Acompanhe cada etapa da sua compra, do pagamento até a entrega.', byCode: true, buttonLabel: 'Rastrear pedido',
      help: 'O número do pedido está no e-mail de confirmação da compra.',
      s1: 'Pedido recebido', h1: 'Recebemos o seu pedido.', s2: 'Pagamento aprovado', h2: 'Pagamento confirmado.', s3: 'Em separação', h3: 'Seu pedido está sendo separado e embalado.',
      s4: 'Enviado', h4: '', s5: 'Saiu para entrega', h5: 'Está a caminho do seu endereço.', s6: 'Entregue', h6: 'Pedido entregue. Aproveite!',
      showItems: true, contactLabel: 'Falar com o atendimento',
    },
  },
};

/** The part of the editor's id space used by whole pages ("product", "checkout"…). */
export const isTemplateKey = (v: string): v is TemplateKey => v in TEMPLATES;

export const FONTS = ['Montserrat', 'Poppins', 'Inter', 'Lato', 'Nunito', 'Raleway', 'DM Sans', 'Playfair Display'] as const;

export const DEFAULT_GLOBAL: ThemeGlobal = {
  logoUrl: '/brand/zalie-logo.png',
  faviconUrl: '/brand/zalie-favicon.png',
  colors: { primary: '#7a2e3f', primaryDark: '#5a1f2d', background: '#faf5f1', accentPink: '#e8b4b8' },
  font: 'Montserrat',
  announcement: {
    enabled: true, items: [], bg: '#2e1218', bg2: '', color: '#ffffff', showInstagram: true, animation: 'none', effect: 'none', seconds: 4, speed: 'normal', separator: 'dot',
    size: 'm', uppercase: false, arrows: false, sticky: false,
  },
  header: { menu: [] },
  footer: { menuTitle: 'Departamentos', menu: [], showContact: true, contactTitle: 'Entre em contato', socialTitle: 'Permaneça conectado', text: '', showPayments: true, legalText: '' },
  social: { instagram: '', facebook: '', tiktok: '', youtube: '' },
  whatsappButton: true,
};

/* ---------------- helpers ---------------- */

export const newId = () => Math.random().toString(36).slice(2, 10);

export function sectionTitle(s: Section): string {
  const def = SECTIONS[s.type];
  // banners have no title: their own names tell one carousel from another ("Black Friday prorrogada")
  const names = s.type === 'slideshow' ? s.blocks.map(b => String(b.settings.alt ?? '').trim()).filter(Boolean) : [];
  const t = def?.titleKey ? s.settings[def.titleKey] : names.length ? names[0] + (s.blocks.length > 1 ? ` e mais ${s.blocks.length - 1}` : '') : null;
  return (typeof t === 'string' && t.trim()) || def?.name || 'Seção';
}

export function blockTitle(sec: Section, b: Block, i: number): string {
  const def = SECTIONS[sec.type]?.block;
  const t = def?.nameField ? b.settings[def.nameField] : null;
  return (typeof t === 'string' && t.trim()) || `${def?.name ?? 'Item'} ${i + 1}`;
}

export function makeSection(type: SectionType): Section {
  const p = SECTIONS[type].preset();
  return { id: newId(), type, visible: true, settings: p.settings, blocks: p.blocks.map(settings => ({ id: newId(), settings })) };
}

/** "2026-12-24T23:59" typed in the editor is Brasília time. */
export const brasiliaTime = (v: string) => (v ? Date.parse(v + ':00-03:00') : NaN);

export const youtubeId = (url: string): string | null => {
  const m = /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/i.exec(url || '');
  return m ? m[1] : null;
};

export const instagramUser = (url: string) => (url || '').replace(/[?#].*$/, '').replace(/\/$/, '').split('/').pop() || '';

/* ---------------- normalization (never trust what comes from the browser) ---------------- */

const HEX = /^#[0-9a-fA-F]{6}$/;
export const isSafeLink = (u: string) => u === '' || /^\/(?!\/)/.test(u) || /^https?:\/\//i.test(u) || /^(mailto|tel):/i.test(u);
export const isSafeImage = (u: string) => (u.startsWith('/') && !u.startsWith('//') && !u.includes('..')) || /^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\//i.test(u);

const str = (v: unknown, max = 300, fallback = '') => (typeof v === 'string' ? v.slice(0, max) : fallback);
const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);
const color = (v: unknown, fallback: string) => (typeof v === 'string' && HEX.test(v) ? v.toLowerCase() : fallback);
const link = (v: unknown) => { const s = str(v, 500).trim(); return isSafeLink(s) ? s : ''; };
/** "@loja", "loja", "instagram.com/loja" or a full link → https://www.instagram.com/loja/ (anything else → ''). */
export function instagramUrl(v: unknown): string {
  const s = str(v, 300).trim();
  if (!s) return '';
  const m = /^(?:https?:\/\/)?(?:www\.)?(?:instagram\.com|instagr\.am)\/([A-Za-z0-9._]{1,30})\/?(?:[?#].*)?$/i.exec(s) ?? /^@?([A-Za-z0-9._]{1,30})$/.exec(s);
  return m ? `https://www.instagram.com/${m[1]}/` : '';
}
const posInt = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v > 0 ? v : null);

export function normImage(v: unknown): ImageRef | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const url = str(o.url, 1000).trim();
  if (!url || !isSafeImage(url)) return null;
  const dim = (x: unknown) => (typeof x === 'number' && x > 0 && x < 20000 ? Math.round(x) : null);
  const focal = (['center', 'top', 'bottom', 'left', 'right'] as const).find(f => f === o.focal);
  return { url, width: dim(o.width), height: dim(o.height), ...(focal && focal !== 'center' ? { focal } : {}) };
}

function normMenu(v: unknown, depth = 0): MenuItem[] {
  if (!Array.isArray(v) || depth > 2) return [];
  return v.slice(0, 40).flatMap(i => {
    if (!i || typeof i !== 'object') return [];
    const o = i as Record<string, unknown>;
    const title = str(o.title, 80).trim();
    const url = link(o.url);
    if (!title) return [];
    return [{ title, url: url || '/', children: normMenu(o.children, depth + 1) }];
  });
}

function normField(f: Field, v: unknown, sanitize: (html: string) => string): unknown {
  switch (f.kind) {
    case 'text': case 'textarea': return f.format === 'instagram' ? instagramUrl(v) : str(v, f.maxLength ?? 500);
    case 'richtext': return sanitize(str(v, 20000));
    case 'image': return normImage(v);
    case 'color': return typeof v === 'string' && HEX.test(v) ? v.toLowerCase() : '';
    case 'toggle': return v === true;
    case 'range': {
      const n = typeof v === 'number' ? v : Number(v);
      if (!Number.isFinite(n)) return f.min ?? 0;
      return Math.min(f.max ?? n, Math.max(f.min ?? n, Math.round(n)));
    }
    case 'segmented': return f.options?.some(o => o.value === v) ? v : f.options?.[0]?.value ?? '';
    case 'link': return link(v);
    case 'collection': return posInt(v);
    case 'products': return Array.isArray(v) ? [...new Set(v.map(posInt).filter((x): x is number => x != null))].slice(0, 60) : [];
    case 'video': { const s = str(v, 300).trim(); return s && youtubeId(s) ? s : ''; }
    case 'datetime': return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v) ? v : '';
    case 'chips': return (f.options ?? []).map(o => o.value).filter(o => Array.isArray(v) && v.includes(o));
    case 'icon': return SERVICE_ICONS.some(o => o.value === v) ? v : SERVICE_ICONS[0].value;
  }
}

function normSettings(fields: Field[], raw: unknown, sanitize: (html: string) => string, defaults: Settings): Settings {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const out: Settings = {};
  for (const f of fields) out[f.key] = normField(f, f.key in o ? o[f.key] : defaults[f.key], sanitize);
  return out;
}

const cleanId = (v: unknown) => (typeof v === 'string' && /^[a-z0-9_-]{1,40}$/i.test(v) ? v : newId());

function normSections(raw: unknown, allowed: SectionType[], sanitize: (html: string) => string, seen: Set<string>): Section[] {
  const list: Section[] = (Array.isArray(raw) ? raw : []).slice(0, 60).flatMap((s: unknown): Section[] => {
    if (!s || typeof s !== 'object') return [];
    const o = s as Record<string, unknown>;
    const def = SECTIONS[o.type as SectionType];
    if (!def || !allowed.includes(def.type)) return [];
    if (isFixed(def.type)) { // one of each; on/off lives in templates.product
      if (seen.has(def.type)) return [];
      seen.add(def.type);
      return [{ id: def.type, type: def.type, visible: true, settings: {}, blocks: [] }];
    }
    const preset = def.preset();
    const blocks = def.block && Array.isArray(o.blocks)
      ? o.blocks.slice(0, def.block.max).map((b: unknown) => {
        const bo = (b && typeof b === 'object' ? b : {}) as Record<string, unknown>;
        return { id: cleanId(bo.id), settings: normSettings(def.block!.fields, bo.settings, sanitize, {}) };
      })
      : [];
    return [{ id: cleanId(o.id), type: def.type, visible: o.visible !== false, settings: normSettings(def.fields, o.settings, sanitize, preset.settings), blocks }];
  });
  for (const s of list) {
    if (isFixed(s.type)) continue;
    if (seen.has(s.id)) s.id = newId();
    seen.add(s.id);
    const bs = new Set<string>();
    for (const b of s.blocks) { if (bs.has(b.id)) b.id = newId(); bs.add(b.id); }
  }
  return list;
}

function normAnnouncement(v: Record<string, unknown>): Announcement {
  const d = DEFAULT_GLOBAL.announcement;
  const one = <T extends string>(x: unknown, list: readonly T[], fallback: T) => list.find(o => o === x) ?? fallback;
  // before 2026-12-23 there was a single phrase (`text` + `link`)
  const raw: unknown[] = Array.isArray(v.items) ? v.items : typeof v.text === 'string' && v.text.trim() ? [{ id: 'frase1', text: v.text, link: v.link }] : [];
  const seen = new Set<string>();
  const items = raw.slice(0, ANN_MAX).flatMap(x => {
    if (!x || typeof x !== 'object') return [];
    const o = x as Record<string, unknown>;
    let id = cleanId(o.id);
    if (seen.has(id)) id = newId();
    seen.add(id);
    return [{ id, text: str(o.text, 160), link: link(o.link) }];
  });
  const seconds = Number(v.seconds);
  return {
    enabled: bool(v.enabled, true), items, bg: color(v.bg, d.bg), bg2: color(v.bg2, ''), color: color(v.color, d.color), showInstagram: bool(v.showInstagram, true),
    animation: one(v.animation, ANN_ANIMATIONS.map(o => o.value), d.animation), effect: one(v.effect, ANN_EFFECTS.map(o => o.value), d.effect),
    seconds: Number.isFinite(seconds) && v.seconds != null ? Math.min(15, Math.max(2, Math.round(seconds))) : d.seconds,
    speed: one(v.speed, ['slow', 'normal', 'fast'], d.speed), separator: one(v.separator, ['dot', 'star', 'heart', 'bar'], d.separator), size: one(v.size, ['s', 'm', 'l'], d.size),
    uppercase: bool(v.uppercase, false), arrows: bool(v.arrows, false), sticky: bool(v.sticky, false),
  };
}

export function normalizeDoc(raw: unknown, sanitize: (html: string) => string = s => s): ThemeDoc {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const g = (r.global && typeof r.global === 'object' ? r.global : {}) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  const d = DEFAULT_GLOBAL;
  const ann = g.announcement ?? {}, ft = g.footer ?? {}, soc = g.social ?? {}, col = g.colors ?? {};
  const img = (v: unknown, fb: string) => { const s = str(v, 1000).trim(); return s && isSafeImage(s) ? s : fb; };
  const global: ThemeGlobal = {
    logoUrl: img(g.logoUrl, d.logoUrl),
    faviconUrl: img(g.faviconUrl, d.faviconUrl),
    colors: {
      primary: color(col.primary, d.colors.primary), primaryDark: color(col.primaryDark, d.colors.primaryDark),
      background: color(col.background, d.colors.background), accentPink: color(col.accentPink, d.colors.accentPink),
    },
    font: FONTS.includes(g.font) ? g.font : d.font,
    announcement: normAnnouncement(ann),
    header: { menu: normMenu(g.header?.menu) },
    footer: {
      menuTitle: str(ft.menuTitle, 60, d.footer.menuTitle), menu: normMenu(ft.menu).map(m => ({ ...m, children: [] })),
      showContact: bool(ft.showContact, true), contactTitle: str(ft.contactTitle, 60, d.footer.contactTitle),
      socialTitle: str(ft.socialTitle, 60, d.footer.socialTitle), text: str(ft.text, 400),
      showPayments: bool(ft.showPayments, true), legalText: str(ft.legalText, 300),
    },
    social: {
      instagram: link(soc.instagram), facebook: link(soc.facebook), tiktok: link(soc.tiktok), youtube: link(soc.youtube),
    },
    whatsappButton: bool(g.whatsappButton, true),
  };
  const seen = new Set<string>(); // ids must be unique (duplicates break the tree and the preview bridge)
  const home = normSections(r.home, HOME_TYPES, sanitize, seen);
  const rawAreas = (r.areas && typeof r.areas === 'object' ? r.areas : {}) as Record<string, unknown>;
  const areas = withFixed(Object.fromEntries(AREA_KEYS.map(k => [k, normSections(rawAreas[k], [...AREAS[k].types, ...FIXED_TYPES.filter(t => (FIXED[t].zones as string[]).includes(k))], sanitize, seen)])) as Record<AreaKey, Section[]>);
  const t = (r.templates && typeof r.templates === 'object' ? r.templates : {}) as Record<string, unknown>;
  const templates = Object.fromEntries((Object.keys(TEMPLATES) as TemplateKey[]).map(k => {
    const def = TEMPLATES[k];
    const raw = (t[k] && typeof t[k] === 'object' ? t[k] : {}) as Settings;
    const v = normSettings(def.fields, raw, sanitize, def.defaults);
    // toggles: missing = default (normField treats missing as false)
    for (const f of def.fields) if (f.kind === 'toggle' && !(f.key in raw)) v[f.key] = def.defaults[f.key] === true;
    return [k, v];
  })) as Record<TemplateKey, Settings>;
  const pagesRaw = (r.pages && typeof r.pages === 'object' ? r.pages : {}) as Record<string, unknown>;
  const pages: Record<string, PageEdit> = {};
  for (const [id, v] of Object.entries(pagesRaw).slice(0, 50)) {
    if (!/^\d{1,9}$/.test(id) || !v || typeof v !== 'object') continue;
    const o = v as Record<string, unknown>;
    const title = str(o.title, 150).trim();
    if (title) pages[id] = { title, bodyHtml: sanitize(str(o.bodyHtml, 200_000)) };
  }
  return { version: 1, global, home, areas, templates, pages };
}
