'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bell, ExternalLink, FolderTree, Inbox, KeyRound, LayoutDashboard, LogOut, Menu, MessageSquare, Package, PackageX, PlugZap, Search, Settings,
  ShoppingBag, ShoppingCart, Star, Store, Ticket, UserCog, Users, X, FileText, ListTree, Paintbrush, Route, Keyboard, BellRing, Megaphone, Gift, Truck, MessageCircleQuestion, Headset, ArrowLeftRight,
  ShieldCheck } from 'lucide-react';
import { CommandPalette, CREATE_LINKS, type PaletteLink } from './command-palette';
import type { LucideIcon } from 'lucide-react';
import { Avatar, Kbd, cx } from './ui/basic';
import { Popover } from './ui/popover';
import { Modal } from './ui/feedback';
import { logoutAction } from '@/lib/admin/actions/auth';
import { notificationsAction, type NotificationItem } from '@/lib/admin/actions/notifications';
import { fmtRelative } from '@/lib/admin/format';
import { useChatPulse } from './chat/pulse';
import { OnlinePill } from './online';

type NavItem = { href: string; label: string; icon: LucideIcon; badge?: number; owner?: boolean; alwaysOpen?: boolean; children?: { href: string; label: string; owner?: boolean; badge?: number }[] };

export type ShellProps = {
  user: { name: string; email: string; role: 'owner' | 'staff' | 'support' };
  /** live chat turned on */
  chatOn: boolean;
  storeName: string;
  counts: { orders: number; reviews: number; messages: number; carts: number; alerts: number; late: number; exchanges: number };
  children: React.ReactNode;
};

export function AdminShell({ user, storeName, counts, chatOn, children }: ShellProps) {
  const pathname = usePathname();
  const waiting = useChatPulse(chatOn);
  const support = user.role === 'support'; // someone hired just to answer the chat: nothing else shows (and the pages refuse too)
  const [open, setOpen] = useState(false);
  const [palette, setPalette] = useState(false);
  const [help, setHelp] = useState(false);
  useEffect(() => { setOpen(false); setPalette(false); }, [pathname]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPalette(p => !p); return; }
      const t = e.target as HTMLElement | null;
      const typing = t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
      if (!typing && !e.metaKey && !e.ctrlKey && !e.altKey) {
        if (e.key === '/') { e.preventDefault(); setPalette(true); }
        else if (e.key === '?') { e.preventDefault(); setHelp(true); }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const [isMac, setIsMac] = useState(true);
  useEffect(() => { setIsMac(/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)); }, []);

  const nav: NavItem[] = support ? [{ href: '/admin/atendimento/', label: 'Atendimento', icon: Headset, badge: waiting }] : [
    { href: '/admin/', label: 'Início', icon: LayoutDashboard },
    { href: '/admin/pedidos/', label: 'Pedidos', icon: ShoppingBag, badge: counts.orders, alwaysOpen: true, children: [{ href: '/admin/rastreios/', label: 'Rastreios', badge: counts.late }, { href: '/admin/trocas/', label: 'Trocas', badge: counts.exchanges }, { href: '/admin/carrinhos/', label: 'Recuperar vendas', badge: counts.carts }] },
    { href: '/admin/produtos/', label: 'Produtos', icon: Package, alwaysOpen: true, children: [{ href: '/admin/colecoes/', label: 'Coleções' }, { href: '/admin/avise-me/', label: 'Avise-me', badge: counts.alerts }] },
    { href: '/admin/clientes/', label: 'Clientes', icon: Users },
    { href: '/admin/marketing/', label: 'Marketing', icon: Megaphone, owner: true },
    { href: '/admin/ofertas/', label: 'Ofertas', icon: Gift, alwaysOpen: true, children: [{ href: '/admin/cupons/', label: 'Cupons' }] },
    { href: '/admin/avaliacoes/', label: 'Avaliações', icon: Star, badge: counts.reviews },
    { href: '/admin/atendimento/', label: 'Atendimento', icon: Headset, badge: waiting, alwaysOpen: true, children: [{ href: '/admin/mensagens/', label: 'Mensagens', badge: counts.messages }, { href: '/admin/assistente/', label: 'Ajuda automática' }] },
  ];
  // "Loja online" entry (owned by the theme editor).
  const salesChannels: NavItem[] = support ? [] : [
    {
      href: '/admin/loja/', label: 'Loja online', icon: Store, children: [
        { href: '/admin/editor/', label: 'Personalizar loja' },
        { href: '/admin/loja/paginas/', label: 'Páginas' },
        { href: '/admin/loja/menus/', label: 'Menus' },
      ],
    },
  ];
  const bottomNav: NavItem[] = [
    { href: '/admin/integracoes/', label: 'Integrações', icon: PlugZap, owner: true },
    { href: '/admin/configuracoes/', label: 'Configurações', icon: Settings, owner: true },
  ];
  const owner = user.role === 'owner';
  const visible = (n: NavItem) => !n.owner || owner;
  const SUB_ICON: Record<string, LucideIcon> = { editor: Paintbrush, paginas: FileText, menus: ListTree, colecoes: FolderTree, carrinhos: ShoppingCart, 'avise-me': BellRing, cupons: Ticket, rastreios: Truck, assistente: MessageCircleQuestion, mensagens: MessageSquare, trocas: ArrowLeftRight };
  const paletteLinks: PaletteLink[] = [
    ...[...nav, ...salesChannels, ...bottomNav].filter(visible).flatMap(n => [
      { href: n.href, label: n.label, icon: n.icon, group: 'Ir para' },
      ...(n.children ?? []).filter(c => !c.owner || owner).map(c => ({ href: c.href, label: c.label, icon: SUB_ICON[c.href.split('/').filter(Boolean).pop() ?? ''] ?? n.icon, group: 'Ir para', keywords: n.label })),
    ]),
    ...(owner ? [
      { href: '/admin/usuarios/', label: 'Usuários e permissões', icon: UserCog, group: 'Configurações', keywords: 'equipe acesso' },
      { href: '/admin/seguranca/', label: 'Segurança', icon: ShieldCheck, group: 'Configurações', keywords: 'ataque ddos login senha histórico quem entrou' },
      { href: '/admin/integracoes/?aba=roteamento', label: 'Quem recebe cada pagamento', icon: Route, group: 'Configurações', keywords: 'gateway pix cartao boleto' },
      { href: '/admin/configuracoes/frete/', label: 'Frete', icon: Settings, group: 'Configurações', keywords: 'cep entrega correios' },
      { href: '/admin/configuracoes/pagamentos/', label: 'Parcelas e Pix', icon: Settings, group: 'Configurações', keywords: 'pagamento desconto' },
      { href: '/admin/marketing/', label: 'Pixels e API de conversões', icon: Megaphone, group: 'Configurações', keywords: 'meta facebook google tiktok analytics pixel utmify' },
      { href: '/admin/configuracoes/notificacoes/', label: 'E-mails para clientes', icon: Settings, group: 'Configurações', keywords: 'notificações templates' },
    ] : []),
    { href: '/admin/pedidos/?view=enviar', label: 'Pedidos para enviar', icon: Inbox, group: 'Atalhos' },
    { href: '/admin/ofertas/promocao/nova/', label: 'Criar promoção (leve 3 por…)', icon: Gift, group: 'Atalhos', keywords: 'kit combo leve pague desconto quantidade' },
    { href: '/admin/ofertas/barra/', label: 'Barra de prêmios', icon: Gift, group: 'Atalhos', keywords: 'carrinho confete progresso' },
    { href: '/admin/ofertas/checkout/', label: 'Oferta na hora de pagar', icon: Gift, group: 'Atalhos', keywords: 'order bump checkout' },
    { href: '/admin/ofertas/um-clique/', label: 'Compra em 1 clique (Pix na hora)', icon: Gift, group: 'Atalhos', keywords: 'upsell obrigado eu quero one click pix' },
    { href: '/admin/ofertas/obrigado/', label: 'Cupom para voltar', icon: Gift, group: 'Atalhos', keywords: 'obrigado cupom' },
    { href: '/admin/editor/?abrir=tracking', label: 'Mudar a página de rastreio', icon: Truck, group: 'Atalhos', keywords: 'rastrear pedido editor' },
    { href: '/admin/avaliacoes/', label: 'Avaliações pendentes', icon: Star, group: 'Atalhos' },
    ...CREATE_LINKS,
    { href: '/admin/conta/', label: 'Minha conta', icon: KeyRound, group: 'Conta', keywords: 'senha' },
  ];
  const tabs = support ? [{ href: '/admin/atendimento/', label: 'Atendimento', icon: Headset, badge: waiting }] : [
    { href: '/admin/', label: 'Início', icon: LayoutDashboard },
    { href: '/admin/pedidos/', label: 'Pedidos', icon: ShoppingBag, badge: counts.orders },
    { href: '/admin/produtos/', label: 'Produtos', icon: Package },
    { href: '/admin/atendimento/', label: 'Atendimento', icon: Headset, badge: waiting },
  ];

  const isActive = (href: string) => href === '/admin/' ? pathname === '/admin' || pathname === '/admin/' : pathname.startsWith(href.replace(/\/$/, ''));

  const sidebar = (
    <nav className="flex h-full flex-col" aria-label="Menu do painel">
      <div className="flex-1 space-y-px overflow-y-auto px-2.5 py-3">
        {nav.filter(visible).map(item => <NavLink key={item.href} item={item} isActive={isActive} role={user.role} />)}
        {salesChannels.length > 0 && <p className="px-2.5 pb-1 pt-5 text-[11px] font-semibold text-gray-500">Canais de vendas</p>}
        {salesChannels.filter(visible).map(item => <NavLink key={item.href} item={item} isActive={isActive} role={user.role} />)}
      </div>
      <div className="space-y-px px-2.5 pb-3 pt-2">
        {bottomNav.filter(visible).map(item => <NavLink key={item.href} item={item} isActive={isActive} role={user.role} />)}
      </div>
    </nav>
  );

  return (
    <div className="min-h-dvh">
      {/* top bar */}
      <header className="fixed inset-x-0 top-0 z-40 flex h-14 items-center gap-2 bg-[#1a1a1a] px-2.5 text-white sm:px-4 print:hidden">
        <button onClick={() => setOpen(true)} className="grid h-9 w-9 place-items-center rounded-lg text-white/80 hover:bg-white/10 lg:hidden" aria-label="Abrir menu">
          <Menu className="h-5 w-5" />
        </button>
        <Link href="/admin/" className="flex min-w-0 items-center gap-2.5 rounded-lg py-1 pr-2 lg:w-[220px]">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#7a2e3f] text-sm font-bold text-white shadow-[inset_0_1px_0_rgba(255,255,255,.2)]">{storeName.slice(0, 1).toUpperCase()}</span>
          <span className="hidden truncate text-sm font-semibold sm:block">{storeName}</span>
        </Link>
        <div className="flex min-w-0 flex-1 justify-center">
          {!support && <button onClick={() => setPalette(true)} className="hidden h-9 w-full max-w-[520px] items-center gap-2 rounded-xl border border-white/10 bg-[#303030] px-3 text-left text-[13px] text-white/50 transition hover:border-white/20 hover:bg-[#383838] md:flex">
            <Search className="h-4 w-4 shrink-0" />
            <span className="flex-1 truncate">Buscar pedidos, produtos, clientes…</span>
            <span className="flex gap-1"><kbd className="rounded border border-white/15 px-1.5 font-sans text-[11px] text-white/60">{isMac ? '⌘' : 'Ctrl'}</kbd><kbd className="rounded border border-white/15 px-1.5 font-sans text-[11px] text-white/60">K</kbd></span>
          </button>}
        </div>
        {!support && <OnlinePill />}
        {!support && <button onClick={() => setPalette(true)} className="grid h-9 w-9 place-items-center rounded-lg text-white/80 hover:bg-white/10 md:hidden" aria-label="Buscar">
          <Search className="h-5 w-5" />
        </button>}
        <a href="/" target="_blank" rel="noreferrer" className="hidden h-9 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium text-white/80 transition hover:bg-white/10 hover:text-white sm:flex">
          <Store className="h-4 w-4" /> Ver loja <ExternalLink className="h-3 w-3 opacity-60" />
        </a>
        {!support && <NotificationsBell />}
        <UserMenu user={user} storeName={storeName} onHelp={() => setHelp(true)} />
      </header>

      {/* desktop sidebar */}
      <aside className="fixed bottom-0 left-0 top-14 z-30 hidden w-60 border-r border-black/[.06] bg-[#ebebeb] lg:block print:hidden">{sidebar}</aside>

      {/* mobile drawer */}
      <AnimatePresence>
        {open && (
          <motion.div className="fixed inset-0 z-50 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="absolute inset-0 bg-gray-900/50" onClick={() => setOpen(false)} />
            <motion.aside initial={{ x: '-100%' }} animate={{ x: 0 }} exit={{ x: '-100%' }} transition={{ type: 'spring', stiffness: 380, damping: 38 }}
              className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-[#ebebeb] shadow-2xl">
              <div className="flex h-14 items-center gap-2.5 bg-[#1a1a1a] px-4 text-white">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-[#7a2e3f] text-sm font-bold">{storeName.slice(0, 1).toUpperCase()}</span>
                <span className="flex-1 truncate text-sm font-semibold">{storeName}</span>
                <button onClick={() => setOpen(false)} className="grid h-9 w-9 place-items-center rounded-lg text-white/70 hover:bg-white/10" aria-label="Fechar menu"><X className="h-5 w-5" /></button>
              </div>
              <div className="min-h-0 flex-1">{sidebar}</div>
              <div className="border-t border-black/[.06] px-2.5 py-2.5">
                <a href="/" target="_blank" rel="noreferrer" className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium text-gray-700 hover:bg-black/5"><ExternalLink className="h-4 w-4 text-gray-500" /> Ver loja</a>
              </div>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="pt-14 lg:pl-60 print:pl-0 print:pt-0">
        <main className="mx-auto w-full max-w-7xl px-3.5 pb-28 pt-5 sm:px-6 sm:pt-6 lg:px-8 lg:pb-12 print:max-w-none print:p-0">
          <motion.div key={pathname} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18, ease: 'easeOut' }}>
            {children}
          </motion.div>
        </main>
      </div>

      {/* mobile bottom navigation */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-gray-200/80 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden print:hidden" aria-label="Navegação principal">
        <div className="mx-auto grid max-w-md grid-cols-5">
          {tabs.map(t => {
            const on = isActive(t.href);
            return (
              <Link key={t.href} href={t.href} className="relative flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium">
                {on && <motion.span layoutId="tab-active" className="absolute inset-x-4 top-0 h-0.5 rounded-full bg-[#1a1a1a]" />}
                <span className="relative">
                  <t.icon className={cx('h-5 w-5', on ? 'text-gray-900' : 'text-gray-400')} strokeWidth={on ? 2.2 : 1.8} />
                  {!!t.badge && <span className="absolute -right-2.5 -top-1.5 min-w-4 rounded-full bg-[#7a2e3f] px-1 text-center text-[10px] font-semibold leading-4 text-white">{t.badge > 9 ? '9+' : t.badge}</span>}
                </span>
                <span className={on ? 'text-gray-900' : 'text-gray-500'}>{t.label}</span>
              </Link>
            );
          })}
          <button onClick={() => setOpen(true)} className="flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium text-gray-500">
            <Menu className="h-5 w-5 text-gray-400" /> Mais
          </button>
        </div>
      </nav>

      {!support && <CommandPalette open={palette} onClose={() => setPalette(false)} links={paletteLinks} />}
      <ShortcutsHelp open={help} onClose={() => setHelp(false)} isMac={isMac} />
    </div>
  );
}

function NavLink({ item, isActive, role }: { item: NavItem; isActive: (href: string) => boolean; role: ShellProps['user']['role'] }) {
  const children = (item.children ?? []).filter(c => !c.owner || role === 'owner');
  const childActive = children.some(c => isActive(c.href));
  const active = isActive(item.href) && !childActive;
  const expanded = !!children.length && (item.alwaysOpen || isActive(item.href) || childActive);
  const Icon = item.icon;
  return (
    <div>
      <Link href={item.href} className={cx('group relative flex h-8 w-full items-center gap-2.5 rounded-lg px-2.5 text-[13px] transition-colors', !active && 'hover:bg-black/[.05]')}>
        {active && <motion.span layoutId="nav-active" className="absolute inset-0 rounded-lg bg-white shadow-[0_1px_0_rgba(0,0,0,.06),0_0_0_1px_rgba(0,0,0,.03)]" transition={{ type: 'spring', stiffness: 520, damping: 42 }} />}
        <Icon className={cx('relative h-4 w-4', active || childActive ? 'text-gray-900' : 'text-gray-500 group-hover:text-gray-800')} strokeWidth={active ? 2.2 : 1.9} />
        <span className={cx('relative flex-1 truncate text-left', active || childActive ? 'font-semibold text-gray-900' : 'font-medium text-gray-700')}>{item.label}</span>
        {!!item.badge && <span className={cx('relative rounded-full px-1.5 text-[11px] font-semibold tabular-nums leading-[18px]', active ? 'bg-gray-100 text-gray-700' : 'bg-black/[.07] text-gray-700')}>{item.badge > 99 ? '99+' : item.badge}</span>}
      </Link>
      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.18 }} className="overflow-hidden">
            <div className="space-y-px py-px pl-[30px]">
              {children.map(c => {
                const on = isActive(c.href);
                return (
                  <Link key={c.href} href={c.href} className={cx('relative flex h-7 items-center rounded-lg px-2.5 text-[13px] transition-colors', on ? 'bg-white font-semibold text-gray-900 shadow-[0_1px_0_rgba(0,0,0,.06)]' : 'font-medium text-gray-600 hover:bg-black/[.05] hover:text-gray-900')}>
                    <span className="min-w-0 flex-1 truncate">{c.label}</span>
                    {!!c.badge && <span className="ml-1 rounded-full bg-black/[.07] px-1.5 text-[11px] font-semibold tabular-nums leading-[18px] text-gray-700">{c.badge > 99 ? '99+' : c.badge}</span>}
                  </Link>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

const NOTIF_ICON: Record<NotificationItem['kind'], { icon: LucideIcon; cls: string }> = {
  order: { icon: ShoppingBag, cls: 'bg-emerald-50 text-emerald-700' },
  review: { icon: Star, cls: 'bg-amber-50 text-amber-700' },
  message: { icon: MessageSquare, cls: 'bg-sky-50 text-sky-700' },
  stock: { icon: PackageX, cls: 'bg-orange-50 text-orange-700' },
};
const SEEN_KEY = 'lf_admin_notif_seen';

function NotificationsBell() {
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[] | null>(null);
  const [seen, setSeen] = useState<string>('');
  const load = useCallback(async () => {
    try { const r = await notificationsAction(); if (r?.ok) setItems(r.data ?? []); } catch { /* offline: keep last */ }
  }, []);
  useEffect(() => {
    setSeen(localStorage.getItem(SEEN_KEY) ?? '');
    load();
    const t = setInterval(() => { if (document.visibilityState === 'visible') load(); }, 60_000);
    return () => clearInterval(t);
  }, [load]);
  const unread = (items ?? []).filter(i => i.at && i.at > seen).length;
  const close = useCallback(() => setOpen(false), []);
  const toggle = () => {
    setOpen(o => !o);
    if (!open) { load(); const now = new Date().toISOString(); localStorage.setItem(SEEN_KEY, now); setTimeout(() => setSeen(now), 1500); }
  };
  return (
    <>
      <button ref={ref} onClick={toggle} className="relative grid h-9 w-9 place-items-center rounded-lg text-white/80 hover:bg-white/10 hover:text-white" aria-label={`Notificações${unread ? ` (${unread} novas)` : ''}`} aria-expanded={open}>
        <Bell className="h-[18px] w-[18px]" />
        {unread > 0 && <span className="absolute right-1 top-1 grid min-w-4 place-items-center rounded-full bg-[#e5484d] px-1 text-[10px] font-bold leading-4 text-white ring-2 ring-[#1a1a1a]">{unread > 9 ? '9+' : unread}</span>}
      </button>
      <Popover open={open} onClose={close} anchorRef={ref} align="end" sheetOnMobile title="Notificações" className="w-[380px] overflow-hidden p-0">
        <div className="hidden items-center justify-between border-b border-gray-100 px-4 py-3 sm:flex">
          <p className="text-sm font-semibold text-gray-900">Notificações</p>
          {items && items.length > 0 && <span className="text-xs text-gray-500">{items.length} {items.length === 1 ? 'item' : 'itens'}</span>}
        </div>
        <div className="max-h-[min(70vh,460px)] overflow-y-auto">
          {items === null ? (
            <div className="space-y-3 p-4">{[0, 1, 2].map(i => <div key={i} className="flex gap-3"><div className="h-8 w-8 animate-pulse rounded-lg bg-gray-100" /><div className="flex-1 space-y-1.5"><div className="h-3 w-2/3 animate-pulse rounded bg-gray-100" /><div className="h-3 w-1/2 animate-pulse rounded bg-gray-100" /></div></div>)}</div>
          ) : items.length === 0 ? (
            <div className="px-6 py-10 text-center">
              <span className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-full bg-[#dcaeb5]/20 text-[#66253a]"><BellRing className="h-5 w-5" /></span>
              <p className="text-sm font-medium text-gray-900">Tudo em dia!</p>
              <p className="mt-0.5 text-xs text-gray-500">Pedidos novos, avaliações e mensagens aparecem aqui.</p>
            </div>
          ) : (
            <ul className="divide-y divide-gray-100">
              {items.map(n => {
                const I = NOTIF_ICON[n.kind];
                const isNew = n.at && n.at > seen;
                return (
                  <li key={n.id}>
                    <Link href={n.href} onClick={close} className="flex gap-3 px-4 py-3 transition hover:bg-gray-50">
                      <span className={cx('grid h-8 w-8 shrink-0 place-items-center rounded-lg', I.cls)}><I.icon className="h-4 w-4" /></span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2"><span className="truncate text-[13px] font-medium text-gray-900">{n.title}</span>{isNew && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#e5484d]" />}</span>
                        <span className="line-clamp-2 text-xs text-gray-500">{n.sub}</span>
                      </span>
                      {n.at && <span className="shrink-0 text-[11px] text-gray-400">{fmtRelative(n.at)}</span>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </Popover>
    </>
  );
}

function UserMenu({ user, storeName, onHelp }: { user: ShellProps['user']; storeName: string; onHelp: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const item = 'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] text-gray-700 hover:bg-gray-100 hover:text-gray-900';
  return (
    <>
      <button ref={ref} onClick={() => setOpen(o => !o)} className="flex items-center gap-2 rounded-lg py-1 pl-1 pr-1 hover:bg-white/10 sm:pr-2" aria-haspopup="menu" aria-expanded={open} aria-label="Menu da conta">
        <Avatar name={user.name} size={30} className="ring-2 ring-white/10" />
        <span className="hidden max-w-32 truncate text-[13px] font-medium text-white/90 xl:block">{user.name.split(' ')[0]}</span>
      </button>
      <Popover open={open} onClose={close} anchorRef={ref} align="end" className="w-64 p-1.5">
        <div className="flex items-center gap-3 px-2.5 py-2.5">
          <Avatar name={user.name} size={36} />
          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold text-gray-900">{user.name}</p>
            <p className="truncate text-xs text-gray-500">{user.email}</p>
          </div>
        </div>
        <p className="mx-2.5 mb-1 rounded-md bg-gray-50 px-2 py-1 text-[11px] text-gray-500">{storeName} · {user.role === 'owner' ? 'Dona(o) da loja' : user.role === 'support' ? 'Atendente' : 'Equipe'}</p>
        <div className="my-1 h-px bg-gray-100" />
        <Link href="/admin/conta/" onClick={close} className={item}><KeyRound className="h-4 w-4 text-gray-500" /> Minha conta</Link>
        {user.role === 'owner' && <Link href="/admin/usuarios/" onClick={close} className={item}><UserCog className="h-4 w-4 text-gray-500" /> Usuários e permissões</Link>}
        {user.role === 'owner' && <Link href="/admin/configuracoes/" onClick={close} className={item}><Settings className="h-4 w-4 text-gray-500" /> Configurações</Link>}
        <a href="/" target="_blank" rel="noreferrer" onClick={close} className={item}><Store className="h-4 w-4 text-gray-500" /> Ver loja <ExternalLink className="ml-auto h-3 w-3 text-gray-400" /></a>
        <button type="button" onClick={() => { close(); onHelp(); }} className={item + ' hidden sm:flex'}><Keyboard className="h-4 w-4 text-gray-500" /> Atalhos de teclado <Kbd className="ml-auto">?</Kbd></button>
        <div className="my-1 h-px bg-gray-100" />
        <form action={logoutAction}>
          <button className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] text-red-600 hover:bg-red-50"><LogOut className="h-4 w-4" /> Sair</button>
        </form>
      </Popover>
    </>
  );
}

function ShortcutsHelp({ open, onClose, isMac }: { open: boolean; onClose: () => void; isMac: boolean }) {
  const rows: [string, React.ReactNode][] = [
    ['Buscar em todo o painel', <><Kbd>{isMac ? '⌘' : 'Ctrl'}</Kbd> <Kbd>K</Kbd></>],
    ['Buscar (atalho rápido)', <Kbd key="s">/</Kbd>],
    ['Próximo / anterior (pedidos)', <><Kbd>J</Kbd> <Kbd>K</Kbd></>],
    ['Abrir pedido selecionado', <Kbd key="e">Enter</Kbd>],
    ['Salvar alterações', <><Kbd>{isMac ? '⌘' : 'Ctrl'}</Kbd> <Kbd>S</Kbd></>],
    ['Ver esta lista', <Kbd key="h">?</Kbd>],
  ];
  return (
    <Modal open={open} onClose={onClose} title="Atalhos de teclado" size="sm">
      <dl className="divide-y divide-gray-100 text-[13px]">
        {rows.map(([k, v]) => <div key={k} className="flex items-center justify-between py-2.5"><dt className="text-gray-700">{k}</dt><dd className="flex items-center gap-1">{v}</dd></div>)}
      </dl>
    </Modal>
  );
}
