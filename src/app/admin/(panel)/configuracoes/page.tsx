import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowRight, Bell, CreditCard, FileText, Megaphone, PlugZap, ShieldCheck, Store, Truck, UserCog, Users, type LucideIcon } from 'lucide-react';
import { requireOwner } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { getIntegrationViews } from '@/lib/admin/integrations';
import { brl } from '@/lib/money';
import { Page, PageHeader } from '@/components/admin/ui/basic';

export const metadata: Metadata = { title: 'Configurações' };

const OLD_TABS: Record<string, string> = { loja: '/admin/configuracoes/loja/', pagamentos: '/admin/configuracoes/pagamentos/', frete: '/admin/configuracoes/frete/', marketing: '/admin/marketing/' };

type Item = { href: string; icon: LucideIcon; title: string; text: string; status?: string; color: string };

export default async function SettingsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireOwner();
  const sp = await searchParams;
  if (sp.aba && OLD_TABS[sp.aba]) redirect(OLD_TABS[sp.aba]);
  const [s, views] = await Promise.all([getSettings(), getIntegrationViews()]);
  const connected = views.filter(v => v.status === 'connected').length;
  const methods = s.payments.methods.map(m => (m === 'pix' ? 'Pix' : m === 'boleto' ? 'Boleto' : s.payments.cardUnavailable ? 'Cartão (indisponível)' : 'Cartão')).join(', ');

  const groups: { title: string; items: Item[] }[] = [
    {
      title: 'Sua loja',
      items: [
        { href: '/admin/configuracoes/loja/', icon: Store, title: 'Dados da loja', text: 'Nome, domínio, contato, WhatsApp e Instagram.', status: s.store.name, color: 'bg-sky-50 text-sky-700' },
        { href: '/admin/loja/paginas/', icon: FileText, title: 'Políticas e páginas', text: 'Trocas e devoluções, privacidade, sobre nós.', color: 'bg-stone-100 text-stone-700' },
      ],
    },
    {
      title: 'Vendas',
      items: [
        { href: '/admin/configuracoes/pagamentos/', icon: CreditCard, title: 'Pagamentos', text: 'Formas de pagamento, parcelas e desconto no Pix.', status: `${methods || 'Nenhuma forma ligada'} · até ${s.payments.maxInstallments}x`, color: 'bg-emerald-50 text-emerald-700' },
        { href: '/admin/configuracoes/frete/', icon: Truck, title: 'Frete e entrega', text: 'CEP de origem, prazo para postar e frete grátis.', status: s.shipping.freeShippingMinCents === 0 ? 'Frete grátis em todo pedido' : s.shipping.freeShippingMinCents ? `Frete grátis acima de ${brl(s.shipping.freeShippingMinCents)}` : 'Sem frete grátis', color: 'bg-amber-50 text-amber-700' },
        { href: '/admin/configuracoes/notificacoes/', icon: Bell, title: 'E-mails para as clientes', text: 'Veja os e-mails que a loja manda em cada etapa do pedido.', color: 'bg-violet-50 text-violet-700' },
      ],
    },
    {
      title: 'Crescimento e ferramentas',
      items: [
        { href: '/admin/marketing/', icon: Megaphone, title: 'Marketing', text: 'Pixels e API de conversões: Meta, TikTok, Google. Para medir seus anúncios.', color: 'bg-rose-50 text-rose-700' },
        { href: '/admin/integracoes/', icon: PlugZap, title: 'Integrações', text: 'Mercado Pago, Melhor Envio, envio de e-mails e mais.', status: `${connected} ${connected === 1 ? 'conectada' : 'conectadas'}`, color: 'bg-teal-50 text-teal-700' },
      ],
    },
    {
      title: 'Pessoas e segurança',
      items: [
        { href: '/admin/seguranca/', icon: ShieldCheck, title: 'Segurança', text: 'O que está protegido, quem entrou no painel e o que fazer num ataque.', color: 'bg-lime-50 text-lime-700' },
        { href: '/admin/usuarios/', icon: Users, title: 'Usuários e permissões', text: 'Quem pode entrar no painel e o que cada um pode fazer.', color: 'bg-indigo-50 text-indigo-700' },
        { href: '/admin/conta/', icon: UserCog, title: 'Minha conta', text: 'Seu nome, e-mail e senha.', color: 'bg-gray-100 text-gray-700' },
      ],
    },
  ];

  return (
    <Page>
      <PageHeader title="Configurações" description="Tudo o que define como a sua loja funciona. Clique num quadro para mudar." />
      <div className="space-y-7">
        {groups.map(g => (
          <section key={g.title}>
            <h2 className="mb-2.5 px-0.5 text-[13px] font-semibold text-gray-600">{g.title}</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {g.items.map(it => (
                <Link key={it.href} href={it.href}
                  className="group flex items-start gap-3.5 rounded-xl border border-gray-200/80 bg-white p-4 shadow-[0_1px_0_rgba(16,24,40,.04),0_1px_3px_rgba(16,24,40,.05)] transition hover:border-gray-300 hover:shadow-md">
                  <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${it.color}`}><it.icon className="h-5 w-5" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5 text-[14px] font-semibold text-gray-900">{it.title}<ArrowRight className="h-3.5 w-3.5 text-gray-300 transition group-hover:translate-x-0.5 group-hover:text-gray-600" /></span>
                    <span className="mt-0.5 block text-[13px] leading-snug text-gray-500">{it.text}</span>
                    {it.status && <span className="mt-2 inline-block max-w-full truncate rounded-md bg-gray-100 px-2 py-0.5 text-xs text-gray-600">{it.status}</span>}
                  </span>
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>
    </Page>
  );
}
