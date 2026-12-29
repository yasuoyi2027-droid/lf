// Client-safe catalog of the plug-and-play integrations for the admin screens (no secrets, only field definitions).
// FIELDS come from the shared catalog (src/lib/integrations/catalog.ts, owned by the checkout agent), so the keys the admin
// saves are exactly the keys the checkout/shipping/email code reads. This file only adds the admin UX on top
// (brand tile, step-by-step help, category). 'blob' (image uploads) is admin-only, so it is defined here.
import { INTEGRATION_FIELDS, type IntegrationDef as SharedDef } from '@/lib/integrations/catalog';

export type IntegrationCategory = 'pagamentos' | 'frete' | 'email' | 'marketing' | 'armazenamento' | 'avisos';
export type PayMethod = 'pix' | 'credit_card' | 'boleto';

export type IntegrationField = {
  key: string;
  label: string;
  secret: boolean;
  help: string;
  placeholder?: string;
  type?: 'text' | 'email' | 'boolean';
  required: boolean;
  aliases?: string[];
  env?: string;
};

export type IntegrationDef = {
  id: string;
  name: string;
  category: IntegrationCategory;
  tagline: string;
  brand: { bg: string; fg: string; mark: string };
  fields: IntegrationField[];
  docsUrl: string;
  docsLabel: string;
  /** Step-by-step, in plain pt-BR, of where to find the keys. */
  steps: string[];
  webhookPath: string | null;
  webhookHelp?: string;
  /** Payment methods the gateway can take (payments only; the live list comes from listGateways()). */
  methods?: PayMethod[];
  /** written from the public docs, never run against the real API */
};

export const CATEGORY_LABEL: Record<IntegrationCategory, { title: string; description: string }> = {
  pagamentos: { title: 'Pagamentos', description: 'Gateways que recebem o dinheiro das vendas. Na aba "Quem recebe cada pagamento" você escolhe qual cuida do Pix, do cartão e do boleto.' },
  frete: { title: 'Frete', description: 'Cálculo de frete no checkout e compra de etiquetas.' },
  email: { title: 'E-mail', description: 'Envio dos e-mails de pedido (confirmação, envio, etc.).' },
  marketing: { title: 'Rastreamento de vendas', description: 'Envia cada venda com a origem (UTM) para você ver o resultado dos anúncios.' },
  avisos: { title: 'Avisos para você', description: 'Mensagem no seu celular quando alguma coisa der errado ou alguém tentar entrar no painel.' },
  armazenamento: { title: 'Armazenamento', description: 'Onde ficam as fotos que você envia pelo painel.' },
};

export const PAY_METHOD_LABEL: Record<PayMethod, string> = { pix: 'Pix', credit_card: 'Cartão de crédito', boleto: 'Boleto' };

type Extra = Omit<IntegrationDef, 'id' | 'name' | 'fields' | 'docsUrl' | 'webhookPath'> & { docsUrl?: string; name?: string };

/** Merges the shared definition (fields, docs, webhook) with the admin presentation. */
function fromShared(id: SharedDef['id'], extra: Extra): IntegrationDef {
  const d = INTEGRATION_FIELDS[id];
  return {
    id, name: extra.name ?? d.name, fields: d.fields, docsUrl: extra.docsUrl ?? d.docsUrl, webhookPath: d.webhookPath ?? null,
    ...extra,
  } as IntegrationDef;
}

export const INTEGRATIONS: IntegrationDef[] = [
  fromShared('mercadopago', {
    category: 'pagamentos', tagline: 'Pix, cartão em até 12x e boleto.',
    brand: { bg: '#009ee3', fg: '#ffffff', mark: 'MP' }, methods: ['pix', 'credit_card', 'boleto'],
    docsUrl: 'https://www.mercadopago.com.br/developers/panel/app', docsLabel: 'Abrir painel de desenvolvedor',
    steps: [
      'Entre em mercadopago.com.br/developers com a conta que recebe as vendas.',
      'Clique em "Suas integrações" e crie uma aplicação (tipo: Pagamentos online, Checkout Transparente).',
      'Abra "Credenciais de produção" e copie o Access Token e a Public Key.',
      'Em "Webhooks", cole a URL abaixo, marque o evento "Pagamentos", salve e copie a "Assinatura secreta".',
    ],
    webhookHelp: 'Cole em Webhooks → Configurar notificações → Modo produção, evento "Pagamentos".',
  }),
  fromShared('appmax', {
    category: 'pagamentos', tagline: 'Pix, cartão e boleto.',
    brand: { bg: '#2d1b69', fg: '#ffffff', mark: 'AX' }, methods: ['pix', 'credit_card', 'boleto'],
    docsLabel: 'Ver documentação da Appmax',
    steps: [
      'Entre no painel da Appmax e abra o menu API → Credenciais. Se o menu não aparecer, peça ao suporte para liberar.',
      'Gere uma credencial e copie o Client ID, o Client Secret (aparece uma vez só) e o External ID.',
      'Em API → Webhooks, cole a URL abaixo, escolha os eventos de pedido e crie um segredo (32 a 64 caracteres). Cole o mesmo segredo aqui.',
    ],
  }),
  fromShared('paradisepag', {
    category: 'pagamentos', tagline: 'Pix.',
    brand: { bg: '#0f766e', fg: '#ffffff', mark: 'PP' }, methods: ['pix'],
    docsLabel: 'Ver documentação da ParadisePag',
    steps: [
      'Entre no portal da ParadisePag.',
      'Vá em Configurações e API e copie a Secret Key (começa com paradise_).',
      'Cadastre a URL de webhook abaixo (postback) para receber a confirmação dos pagamentos.',
    ],
  }),
  fromShared('atomicfypag', {
    category: 'pagamentos', tagline: 'Pix.',
    brand: { bg: '#00a862', fg: '#ffffff', mark: 'AP' }, methods: ['pix'],
    docsLabel: 'Ver documentação da AtomicfyPag',
    steps: [
      'Entre no painel da AtomicfyPag e abra o menu API.',
      'Copie a Secret Key (começa com lgprod_sk_), cole abaixo e salve.',
      'Pronto. A loja já manda o endereço de aviso junto com cada Pix: não precisa cadastrar webhook lá.',
    ],
  }),
  fromShared('beehive', {
    category: 'pagamentos', tagline: 'Pix com envio do rastreio.',
    brand: { bg: '#f5b301', fg: '#18181b', mark: 'BH' }, methods: ['pix'],
    docsLabel: 'Ver documentação da Beehive',
    steps: [
      'Entre no painel da Beehive e abra Configurações > Credenciais de API.',
      'Copie a Chave secreta, cole abaixo e salve.',
      'Pronto. A loja manda o endereço de aviso junto com cada Pix, e o código de rastreio quando você marcar o pedido como enviado.',
    ],
  }),
  fromShared('ironpay', {
    category: 'pagamentos', tagline: 'Pix e boleto.',
    brand: { bg: '#18181b', fg: '#ffffff', mark: 'IP' }, methods: ['pix', 'boleto'],
    docsLabel: 'Ver documentação da IronPay',
    steps: [
      'Entre no painel da IronPay → Configurações → API e copie o API Token.',
      'A IronPay exige um produto: crie um produto chamado "Pedido da loja" com uma oferta.',
      'Copie o hash do produto e o hash da oferta e cole abaixo.',
      'Cadastre a URL de webhook abaixo (postback) para receber a confirmação dos pagamentos.',
    ],
  }),
  fromShared('melhorenvio', {
    category: 'frete', tagline: 'Cotação de Correios e transportadoras, etiquetas e rastreio.',
    brand: { bg: '#ff6b00', fg: '#ffffff', mark: 'ME' },
    docsUrl: 'https://melhorenvio.com.br/painel/gerenciar/tokens', docsLabel: 'Gerar token no Melhor Envio',
    steps: [
      'Entre em melhorenvio.com.br com a conta da loja.',
      'Clique no seu nome → Configurações → Permissões de acesso (Tokens).',
      'Clique em "Novo token", marque cotação, carrinho, compra, geração, impressão, rastreio e leitura de usuário, e copie o token.',
      'Coloque saldo na carteira do Melhor Envio para conseguir comprar etiquetas.',
    ],
  }),
  fromShared('telegram', {
    category: 'avisos', tagline: 'Pix que falhou, erro na loja e tentativa de entrar no painel.',
    brand: { bg: '#229ED9', fg: '#ffffff', mark: 'TG' },
    docsUrl: 'https://t.me/BotFather', docsLabel: 'Abrir o BotFather',
    steps: [
      'No Telegram, abra o @BotFather (o que tem o selo azul) e mande /newbot.',
      'Escolha um nome (ex.: Avisos Zalie) e um usuário que termine em "bot". Ele responde com o token: copie.',
      'Abra a conversa com o seu bot novo e mande "oi". Sem isso ele não pode falar com você.',
      'Cole o token aqui e salve. Chega uma mensagem de teste no seu Telegram na hora.',
    ],
  }),
  fromShared('resend', {
    name: 'Resend', category: 'email', tagline: 'Envia os e-mails de pedido para suas clientes.',
    brand: { bg: '#000000', fg: '#ffffff', mark: 'R' },
    docsUrl: 'https://resend.com/api-keys', docsLabel: 'Criar chave no Resend',
    steps: [
      'Crie uma conta grátis em resend.com.',
      'Em "Domains", adicione o domínio da loja e copie os registros DNS para onde o domínio está (Registro.br, Hostinger, Vercel…).',
      'Em "API Keys", crie uma chave com permissão "Sending access" e copie.',
      'Preencha o remetente com um e-mail do domínio verificado (ex.: Loja <pedidos@sualoja.com.br>).',
    ],
  }),
  fromShared('utmify', {
    category: 'marketing', tagline: 'Mostra quais anúncios e campanhas geraram cada venda.',
    brand: { bg: '#2563eb', fg: '#ffffff', mark: 'U' },
    docsUrl: 'https://app.utmify.com.br', docsLabel: 'Abrir UTMify',
    steps: [
      'Entre em app.utmify.com.br.',
      'Vá em Integrações → Webhooks → Credenciais de API.',
      'Clique em "Adicionar credencial", dê um nome (ex.: Loja própria) e copie o token.',
      'Seus anúncios precisam usar os parâmetros UTM que a UTMify indica.',
    ],
  }),
  // Pixel + API de conversões. Full screen with tests and the delivery log: /admin/marketing/.
  fromShared('meta', {
    name: 'Meta (Facebook e Instagram)', category: 'marketing', tagline: 'Pixel + API de Conversões: conta as vendas dos anúncios, inclusive Pix pago depois.',
    brand: { bg: '#0866ff', fg: '#ffffff', mark: 'f' },
    docsUrl: 'https://business.facebook.com/events_manager2', docsLabel: 'Abrir Gerenciador de Eventos',
    steps: [
      'Abra o Gerenciador de Eventos da Meta (business.facebook.com/events_manager2).',
      'Clique no seu Pixel (conjunto de dados) e copie o número do ID.',
      'Em Configurações > API de Conversões, clique em "Gerar token de acesso" e copie.',
      'Mais simples ainda: use a tela Marketing (menu lateral), que tem o passo a passo e o botão de teste.',
    ],
  }),
  fromShared('tiktok', {
    name: 'TikTok', category: 'marketing', tagline: 'Pixel + Events API: vendas do TikTok Ads sem perder nenhuma.',
    brand: { bg: '#000000', fg: '#ffffff', mark: 'TT' },
    docsUrl: 'https://ads.tiktok.com/i18n/events_manager', docsLabel: 'Abrir Eventos do TikTok',
    steps: [
      'No TikTok Ads, vá em Ferramentas > Eventos > Eventos da Web.',
      'Abra o seu pixel e copie o código (começa com C).',
      'Em Configurações do pixel, clique em "Gerar token de acesso" e copie.',
    ],
  }),
  fromShared('google', {
    name: 'Google (GA4 e Ads)', category: 'marketing', tagline: 'Google Analytics 4 + conversão de compra do Google Ads.',
    brand: { bg: '#ffffff', fg: '#4285f4', mark: 'G' },
    docsUrl: 'https://analytics.google.com', docsLabel: 'Abrir Google Analytics',
    steps: [
      'No Google Analytics: Administrador > Fluxos de dados > seu site. Copie o "ID da métrica" (G-…).',
      'Na mesma tela, abra "Chaves secretas da API do Measurement Protocol", crie uma e copie.',
      'Google Ads (opcional): Metas > Conversões > sua compra > Configurar tag. Copie o ID (AW-…) e o rótulo.',
    ],
  }),
  {
    id: 'blob', name: 'Vercel Blob', category: 'armazenamento', tagline: 'Guarda as fotos dos produtos e banners na nuvem.',
    brand: { bg: '#111111', fg: '#ffffff', mark: '▲' },
    docsUrl: 'https://vercel.com/dashboard/stores', docsLabel: 'Abrir Storage na Vercel',
    steps: [
      'Na Vercel, abra o projeto da loja → aba Storage.',
      'Clique em "Create Database" → Blob, dê um nome e conecte ao projeto.',
      'Escolha acesso Public. Pronto: a loja se conecta sozinha, sem colar nada aqui (deixe o campo abaixo vazio).',
    ],
    webhookPath: null,
    fields: [
      { key: 'token', label: 'Token de leitura e escrita', secret: true, required: true, env: 'BLOB_READ_WRITE_TOKEN', placeholder: 'vercel_blob_rw_…', help: 'Começa com vercel_blob_rw_.' },
    ],
  },
];

export const integrationDef = (id: string) => INTEGRATIONS.find(i => i.id === id);
export const PAYMENT_GATEWAYS = INTEGRATIONS.filter(i => i.category === 'pagamentos');

export type IntegrationStatus = 'connected' | 'off' | 'not_configured' | 'error';

/** Serializable view of one integration for the browser: never contains a secret. */
export type IntegrationView = {
  id: string;
  enabled: boolean;
  status: IntegrationStatus;
  /** values come from Vercel environment variables, not from the panel */
  viaEnv: boolean;
  updatedAt: string | null;
  fields: Record<string, { set: boolean; value: string; masked: string; fromEnv: boolean }>;
  lastTest: { ok: boolean | null; message: string; at: string } | null;
  /** payments: methods it can take right now, notes about missing settings, full webhook URL */
  methods?: PayMethod[];
  notes?: string[];
  webhookUrl?: string | null;
};

export type PaymentRouting = Record<PayMethod, string>;
