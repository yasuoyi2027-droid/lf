// Plug-and-play integrations catalog (client-safe: no secrets here, only field definitions).
// The admin renders the "Integrações" forms from INTEGRATION_FIELDS; values are saved with saveIntegration()
// (src/lib/integrations.ts, encrypted in the DB). Each field also accepts an env var as fallback.
// OWNER: checkout agent.

export type IntegrationField = {
  key: string;
  label: string;
  secret: boolean; // never sent back to the browser (show maskSecret())
  required: boolean;
  help: string;
  env?: string; // fallback env var
  /** other keys the same value may be saved under (older admin forms) */
  aliases?: string[];
  type?: 'text' | 'email' | 'boolean';
  placeholder?: string;
};

export type IntegrationDef = {
  id: 'mercadopago' | 'appmax' | 'paradisepag' | 'atomicfypag' | 'ironpay' | 'melhorenvio' | 'resend' | 'utmify' | 'meta' | 'tiktok' | 'google' | 'nuvemshop';
  name: string;
  category: 'payment' | 'shipping' | 'email' | 'tracking' | 'stock';
  description: string;
  docsUrl: string;
  /** relative webhook URL to paste in the provider panel (see listGateways().webhookUrl for the full URL with token) */
  webhookPath?: string;
  /** written from the public docs, never run against the real API */
  experimental?: boolean;
  logo?: string;
  fields: IntegrationField[];
};

export const INTEGRATIONS: IntegrationDef[] = [
  {
    id: 'mercadopago', name: 'Mercado Pago', category: 'payment',
    description: 'Pix, cartão (até 12x) e boleto. Checkout transparente: o cartão é criptografado no navegador.',
    docsUrl: 'https://www.mercadopago.com.br/developers/pt/docs/checkout-api/landing',
    webhookPath: '/api/webhooks/mercadopago/',
    fields: [
      { key: 'accessToken', label: 'Access Token', secret: true, required: true, env: 'MP_ACCESS_TOKEN', placeholder: 'APP_USR-…', help: 'Suas integrações > sua aplicação > Credenciais de produção > Access Token.' },
      { key: 'publicKey', label: 'Public Key', secret: false, required: false, env: 'NEXT_PUBLIC_MP_PUBLIC_KEY', placeholder: 'APP_USR-…', help: 'Mesma tela. Necessária para aceitar cartão.' },
      { key: 'webhookSecret', label: 'Assinatura secreta do Webhook', secret: true, required: false, env: 'MP_WEBHOOK_SECRET', help: 'Suas integrações > Webhooks: cole a URL mostrada aqui, marque "Pagamentos", salve e copie a assinatura secreta. Sem ela os avisos de pagamento são recusados.' },
      { key: 'statementDescriptor', label: 'Nome na fatura', secret: false, required: false, env: 'MP_STATEMENT_DESCRIPTOR', placeholder: 'ZALIEMODA', help: 'Até 13 caracteres.' },
    ],
  },
  {
    id: 'appmax', name: 'Appmax', category: 'payment', experimental: true,
    description: 'Pix, cartão e boleto pela API v1 (OAuth). O cartão é tokenizado no navegador pelo Appmax JS.',
    docsUrl: 'https://docs.appmax.com.br',
    webhookPath: '/api/webhooks/appmax/',
    fields: [
      { key: 'clientId', label: 'Client ID', secret: false, required: true, env: 'APPMAX_CLIENT_ID', help: 'Painel Appmax > API > Credenciais. (Se o menu API não aparecer, peça ao suporte para liberar.)' },
      { key: 'clientSecret', label: 'Client Secret', secret: true, required: true, env: 'APPMAX_CLIENT_SECRET', help: 'Aparece uma única vez ao gerar a credencial.' },
      { key: 'externalId', label: 'External ID', secret: false, required: false, env: 'APPMAX_EXTERNAL_ID', help: 'No mesmo cartão das credenciais. Necessário para aceitar cartão.' },
      { key: 'webhookSecret', label: 'Segredo do Webhook', secret: true, required: false, env: 'APPMAX_WEBHOOK_SECRET', help: 'API > Webhooks: cole a URL mostrada aqui, escolha os eventos de pedido e defina um segredo (32 a 64 caracteres).' },
      { key: 'sandbox', label: 'Modo sandbox (teste)', secret: false, required: false, env: 'APPMAX_SANDBOX', type: 'boolean', help: 'Ligado = ambiente de testes da Appmax.' },
    ],
  },
  {
    id: 'paradisepag', name: 'ParadisePag', category: 'payment', experimental: true,
    description: 'Pix. (A API pública da ParadisePag não documenta cartão nem boleto.)',
    docsUrl: 'https://multi.paradisepags.com/documentation',
    webhookPath: '/api/webhooks/paradisepag/',
    fields: [
      { key: 'apiKey', label: 'Secret Key', secret: true, required: true, env: 'PARADISEPAG_API_KEY', aliases: ['secretKey'], placeholder: 'paradise_…', help: 'Portal ParadisePag > Configurações e API.' },
      { key: 'baseUrl', label: 'URL da API (opcional)', secret: false, required: false, env: 'PARADISEPAG_BASE_URL', placeholder: 'https://multi.paradisepags.com/api/v1', help: 'Deixe em branco para usar o padrão.' },
    ],
  },
  {
    id: 'atomicfypag', name: 'AtomicfyPag', category: 'payment', experimental: true,
    description: 'Pix.',
    docsUrl: 'https://atomicfypag.com/docs',
    // no webhookPath on purpose: every Pix already carries the address, nothing to paste in their panel
    fields: [
      { key: 'apiKey', label: 'Secret Key', secret: true, required: true, env: 'ATOMICFYPAG_API_KEY', aliases: ['secretKey'], placeholder: 'lgprod_sk_…', help: 'Painel AtomicfyPag > API. É a que começa com lgprod_sk_.' },
    ],
  },
  {
    id: 'ironpay', name: 'IronPay', category: 'payment', experimental: true,
    description: 'Pix e boleto. (Cartão na IronPay exige os dados do cartão no servidor da loja, então fica desativado por segurança.)',
    docsUrl: 'https://docs.ironpayapp.com.br',
    webhookPath: '/api/webhooks/ironpay/',
    fields: [
      { key: 'apiToken', label: 'API Token', secret: true, required: true, env: 'IRONPAY_API_TOKEN', help: 'Painel IronPay > Configurações > API.' },
      { key: 'offerHash', label: 'Hash da oferta', secret: false, required: true, env: 'IRONPAY_OFFER_HASH', help: 'A IronPay exige uma oferta. Crie um produto "Pedido da loja" com uma oferta e cole o hash da oferta.' },
      { key: 'productHash', label: 'Hash do produto', secret: false, required: true, env: 'IRONPAY_PRODUCT_HASH', help: 'Hash do mesmo produto.' },
    ],
  },
  {
    id: 'melhorenvio', name: 'Melhor Envio', category: 'shipping',
    description: 'Cotação de frete em tempo real, compra de etiquetas e rastreio automático.',
    docsUrl: 'https://docs.melhorenvio.com.br',
    fields: [
      { key: 'token', label: 'Token', secret: true, required: true, env: 'MELHOR_ENVIO_TOKEN', help: 'Melhor Envio > Configurações > Permissões de acesso > Gerar token (marque cotação, carrinho, compra, geração, impressão, rastreio e leitura de usuário).' },
      { key: 'contactEmail', label: 'E-mail técnico', secret: false, required: false, env: 'MELHOR_ENVIO_EMAIL_CONTATO', type: 'email', help: 'O Melhor Envio pede um e-mail de contato nas chamadas.' },
      { key: 'sandbox', label: 'Modo sandbox (teste)', secret: false, required: false, env: 'MELHOR_ENVIO_SANDBOX', type: 'boolean', help: 'Ligado = sandbox.melhorenvio.com.br (token do sandbox).' },
    ],
  },
  {
    id: 'resend', name: 'Resend (e-mails)', category: 'email',
    description: 'E-mails de pedido recebido, pagamento aprovado, envio, entrega e avaliação.',
    docsUrl: 'https://resend.com/docs',
    fields: [
      { key: 'apiKey', label: 'API Key', secret: true, required: true, env: 'RESEND_API_KEY', placeholder: 're_…', help: 'resend.com > API Keys. Antes, verifique seu domínio em Domains.' },
      { key: 'from', label: 'Remetente', secret: false, required: false, env: 'EMAIL_FROM', placeholder: 'Zalie Moda <pedidos@seudominio.com.br>', help: 'Precisa ser de um domínio verificado no Resend.' },
      { key: 'adminEmail', label: 'E-mail que recebe os avisos', secret: false, required: false, env: 'EMAIL_ADMIN', type: 'email', help: 'Novo pedido e formulário de contato. Padrão: e-mail de contato da loja.' },
    ],
  },
  {
    id: 'utmify', name: 'UTMify', category: 'tracking',
    description: 'Envia cada venda (com as UTMs) para a UTMify: aguardando pagamento, pago, recusado, estornado.',
    docsUrl: 'https://docs.utmify.com.br/envio-de-vendas',
    fields: [
      { key: 'apiToken', label: 'Credencial de API', secret: true, required: true, env: 'UTMIFY_API_TOKEN', help: 'UTMify > Integrações > Webhooks > Credenciais de API > Adicionar credencial.' },
      { key: 'platform', label: 'Nome da plataforma', secret: false, required: false, env: 'UTMIFY_PLATFORM', placeholder: 'ZalieModa', help: 'Como as vendas aparecem na UTMify. Padrão: nome da loja.' },
    ],
  },
  // Pixel (browser) + Conversions API (server), deduplicated by event_id. See src/lib/tracking/ and /admin/marketing/.
  {
    id: 'meta', name: 'Meta (Facebook e Instagram)', category: 'tracking',
    description: 'Pixel no navegador + API de Conversões no servidor (as vendas de Pix e boleto pagas depois também chegam).',
    docsUrl: 'https://developers.facebook.com/docs/marketing-api/conversions-api',
    fields: [
      { key: 'pixelId', label: 'ID do Pixel (conjunto de dados)', secret: false, required: true, env: 'META_PIXEL_ID', placeholder: '123456789012345', help: 'Gerenciador de Eventos > Fontes de dados > seu Pixel > Configurações: o número que aparece em "ID".' },
      { key: 'accessToken', label: 'Token da API de Conversões', secret: true, required: false, env: 'META_CAPI_TOKEN', placeholder: 'EAAG…', help: 'Mesma tela > "API de Conversões" > "Gerar token de acesso".' },
      { key: 'testEventCode', label: 'Código de teste (opcional)', secret: false, required: false, env: 'META_TEST_EVENT_CODE', placeholder: 'TEST12345', help: 'Gerenciador de Eventos > Testar eventos. Use só enquanto testa: com ele preenchido os eventos vão para a aba de teste. Apague depois.' },
    ],
  },
  {
    id: 'tiktok', name: 'TikTok', category: 'tracking',
    description: 'Pixel do TikTok + Events API no servidor, sem contar a mesma venda duas vezes.',
    docsUrl: 'https://business-api.tiktok.com/portal/docs?id=1771100865818625',
    fields: [
      { key: 'pixelCode', label: 'Código do Pixel', secret: false, required: true, env: 'TIKTOK_PIXEL_CODE', placeholder: 'C4ABCDEFGHIJ123456', help: 'TikTok Ads > Ferramentas > Eventos > Web > seu Pixel: o código ao lado do nome.' },
      { key: 'accessToken', label: 'Token da Events API', secret: true, required: false, env: 'TIKTOK_EVENTS_TOKEN', help: 'Mesma tela > Configurações > "Gerar token de acesso".' },
      { key: 'testEventCode', label: 'Código de teste (opcional)', secret: false, required: false, env: 'TIKTOK_TEST_EVENT_CODE', placeholder: 'TEST12345', help: 'Mesma tela > aba "Testar eventos". Apague depois de testar.' },
    ],
  },
  {
    id: 'google', name: 'Google (Analytics 4 e Google Ads)', category: 'tracking',
    description: 'GA4 no navegador + Measurement Protocol no servidor para as compras. Conversão do Google Ads com conversões otimizadas.',
    docsUrl: 'https://developers.google.com/analytics/devguides/collection/protocol/ga4',
    fields: [
      { key: 'ga4Id', label: 'ID da métrica do GA4', secret: false, required: true, env: 'GA4_MEASUREMENT_ID', placeholder: 'G-XXXXXXXXXX', help: 'Google Analytics > Administrador > Fluxos de dados > seu site: "ID da métrica" (começa com G-).' },
      { key: 'apiSecret', label: 'Chave secreta da API (Measurement Protocol)', secret: true, required: false, env: 'GA4_API_SECRET', help: 'Mesma tela do fluxo > "Chaves secretas da API do Measurement Protocol" > Criar.' },
      { key: 'adsId', label: 'ID de conversão do Google Ads (opcional)', secret: false, required: false, env: 'GOOGLE_ADS_ID', placeholder: 'AW-123456789', help: 'Google Ads > Metas > Conversões > sua conversão de compra > Configurar tag > "ID de conversão" (AW-…).' },
      { key: 'adsPurchaseLabel', label: 'Rótulo da conversão de compra (opcional)', secret: false, required: false, env: 'GOOGLE_ADS_PURCHASE_LABEL', placeholder: 'AbC-D_efG-h12_34-567', help: 'Na mesma tela, o "Rótulo de conversão".' },
    ],
  },
  {
    id: 'nuvemshop', name: 'Nuvemshop (estoque)', category: 'stock', experimental: true,
    description: 'Um estoque só para as duas lojas: o que vender lá sai daqui também.',
    docsUrl: 'https://tiendanube.github.io/api-documentation/authentication',
    fields: [
      { key: 'storeId', label: 'ID da loja na Nuvemshop', secret: false, required: true, env: 'NUVEMSHOP_STORE_ID', placeholder: '1234567', help: 'É o "user_id" que vem junto com o token.' },
      { key: 'accessToken', label: 'Token de acesso', secret: true, required: true, env: 'NUVEMSHOP_ACCESS_TOKEN', help: 'Token do aplicativo com permissão de produtos (write_products).' },
      { key: 'pushSales', label: 'Dar baixa lá também', secret: false, required: false, env: 'NUVEMSHOP_PUSH', type: 'boolean', help: 'Ligado: venda paga aqui diminui o estoque na Nuvemshop (e cancelamento devolve). Desligado: só lê o estoque de lá, e você dá baixa na Nuvemshop na mão quando enviar o pedido.' },
    ],
  },
];

export const INTEGRATION_FIELDS: Record<IntegrationDef['id'], IntegrationDef> =
  Object.fromEntries(INTEGRATIONS.map(i => [i.id, i])) as Record<IntegrationDef['id'], IntegrationDef>;
