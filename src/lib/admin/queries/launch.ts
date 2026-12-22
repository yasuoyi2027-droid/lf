import 'server-only';
// "Primeiros passos" on the dashboard: what is still missing before real customers can buy. Everything is read from the real state.
import { sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { siteUrl } from '@/lib/checkout/site';
import { getIntegrationViews, readAdminSetting } from '@/lib/admin/integrations';
import { PAYMENT_GATEWAYS } from '@/lib/admin/integrations-catalog';
import { readPublished } from '@/lib/theme/store';

export const LAUNCH_KEY = 'admin.launch.hidden' as const;
export type LaunchStep = { id: string; title: string; text: string; href: string; cta: string; done: boolean; optional?: boolean };

/** Banner links of the published home that point to a product that is gone or switched off. */
async function deadBannerLinks(): Promise<number> {
  const doc = await readPublished();
  const handles = new Set<string>();
  const walk = (v: unknown) => {
    if (typeof v === 'string') { const m = v.match(/^\/produtos\/([a-z0-9-]+)\/?$/i); if (m) handles.add(m[1]); }
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  walk(doc.home.filter(x => x.visible));
  if (!handles.size) return 0;
  const found = await db.execute<{ handle: string }>(sql`select handle from products where status = 'active' and handle in (${sql.join([...handles].map(h => sql`${h}`), sql`, `)})`);
  return handles.size - found.length;
}

export async function getLaunchSteps(userId: string): Promise<{ steps: LaunchStep[]; hidden: boolean }> {
  const [hidden, s, views, dead, [facts]] = await Promise.all([
    readAdminSetting<boolean>(LAUNCH_KEY, false), getSettings(), getIntegrationViews(), deadBannerLinks(),
    db.execute<{ sale: boolean; mfa: boolean; privacy: boolean }>(sql`select
      exists(select 1 from orders where paid_at is not null and payment_provider <> 'simulated') as sale,
      exists(select 1 from pages where handle = 'politica-de-privacidade' and is_visible and body_html !~ '\\[[^]]+\\]') as privacy,
      exists(select 1 from admin_users where id = ${userId} and totp_enabled_at is not null) as mfa`),
  ]);
  const on = (id: string) => views.some(v => v.id === id && v.status === 'connected');
  const gateway = PAYMENT_GATEWAYS.some(g => on(g.id));
  const site = siteUrl();
  return {
    hidden,
    steps: [
      { id: 'pay', title: 'Receber pagamentos', text: 'Conecte o Mercado Pago (ou outro) para o dinheiro cair na sua conta.', href: '/admin/integracoes/?abrir=mercadopago', cta: 'Conectar', done: gateway },
      { id: 'ship', title: 'Conferir o frete', text: 'Coloque o CEP de onde você envia e confira os preços. Os de agora são só um exemplo.', href: '/admin/configuracoes/frete/', cta: 'Conferir', done: !!s.shipping.originCep && (on('melhorenvio') || s.shipping.manualRates.length > 0) },
      { id: 'mail', title: 'Mandar e-mails para as clientes', text: 'Conecte o Resend para o "pedido confirmado" chegar sozinho.', href: '/admin/integracoes/?abrir=resend', cta: 'Conectar', done: on('resend') },
      { id: 'domain', title: 'Usar o seu endereço (.com.br)', text: 'Publique na Vercel com o seu domínio.', href: '/admin/configuracoes/loja/', cta: 'Ver', done: site.startsWith('https://') && !/localhost|\.vercel\.app/.test(site) },
      { id: 'privacy', title: 'Completar a Política de Privacidade', text: 'Troque o que está entre [colchetes] pelos dados da sua empresa e publique a página.', href: '/admin/loja/paginas/', cta: 'Completar', done: !!facts?.privacy },
      { id: 'banners', title: 'Arrumar links dos banners', text: dead ? `${dead} ${dead === 1 ? 'link aponta' : 'links apontam'} para produto que não existe aqui.` : 'Todos os banners levam para uma página que existe.', href: '/admin/editor/', cta: 'Arrumar', done: dead === 0 },
      { id: 'test', title: 'Fazer uma compra de verdade', text: 'Compre algo barato no Pix para ver o caminho inteiro funcionando.', href: '/', cta: 'Abrir loja', done: !!facts?.sale },
      { id: 'pixel', title: 'Medir os anúncios', text: 'Conecte o pixel da Meta, TikTok ou Google.', href: '/admin/marketing/', cta: 'Conectar', done: on('meta') || on('tiktok') || on('google'), optional: true },
      { id: 'mfa', title: 'Proteger sua conta', text: 'Peça um código do celular além da senha.', href: '/admin/conta/', cta: 'Ativar', done: !!facts?.mfa, optional: true },
    ],
  };
}
