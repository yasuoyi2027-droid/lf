import type { Metadata } from 'next';
import Link from 'next/link';
import { Download, Inbox, Mail, MailPlus, Users } from 'lucide-react';
import { requireAdmin } from '@/lib/auth';
import { MESSAGES_PAGE, getMessage, listMessages, newsletterStats, senderSummary } from '@/lib/admin/queries/messages';
import { fmtRelative } from '@/lib/admin/format';
import { Avatar, Card, EmptyState, Page, PageHeader, btn } from '@/components/admin/ui/basic';
import { Pagination, SearchInput, ViewTabs } from '@/components/admin/ui/controls';
import { InboxItem, InboxShell } from '@/components/admin/ui/inbox';
import { MessagePane, SubscriberList } from '@/components/admin/messages/message-list';

export const metadata: Metadata = { title: 'Mensagens' };

const SOURCE: Record<string, string> = { footer: 'Rodapé da loja', popup: 'Janela de boas-vindas', checkout: 'Na compra', home: 'Página inicial' };

export default async function MessagesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const me = await requireAdmin();
  const sp = await searchParams;
  const tab = sp.aba === 'newsletter' ? 'newsletter' : 'mensagens';

  if (tab === 'newsletter') {
    const [{ page, rows, total, all, last30 }, msgs] = await Promise.all([newsletterStats(sp), listMessages({})]);
    return (
      <Page width="wide">
        <PageHeader title="Mensagens" description="O que as clientes mandaram pelo site e quem quer receber novidades por e-mail."
          actions={me.role === 'owner' ? <a href="/admin/exportar/newsletter/" className={btn('secondary')}><Download className="h-4 w-4" /> Baixar lista de e-mails</a> : undefined} />
        <div className="mb-4 grid grid-cols-2 gap-3 sm:max-w-md">
          <Card className="!p-4"><p className="flex items-center gap-1.5 text-xs text-gray-500"><Users className="h-3.5 w-3.5" /> Inscritos no total</p><p className="mt-1 text-xl font-semibold tabular-nums">{all.toLocaleString('pt-BR')}</p></Card>
          <Card className="!p-4"><p className="flex items-center gap-1.5 text-xs text-gray-500"><MailPlus className="h-3.5 w-3.5" /> Novos (30 dias)</p><p className="mt-1 text-xl font-semibold tabular-nums">{last30.toLocaleString('pt-BR')}</p></Card>
        </div>
        <Card padded={false}>
          <div className="border-b border-gray-100 px-2 pt-1"><ViewTabs current="newsletter" tabs={tabs(msgs.unread, all)} /></div>
          <p className="border-b border-gray-100 bg-gray-50/60 px-4 py-2 text-xs text-gray-600">Pessoas que deixaram o e-mail para receber promoções. Baixe a lista para usar no seu programa de e-mail marketing.</p>
          <div className="border-b border-gray-100 px-3 py-2.5"><SearchInput placeholder="Buscar e-mail" className="sm:max-w-sm" /></div>
          {rows.length === 0 ? <EmptyState icon={Mail} title={sp.q ? 'Nenhum e-mail encontrado' : 'Ninguém inscrito ainda'} description={sp.q ? 'Tente outra busca.' : 'Quem deixar o e-mail no rodapé da loja aparece aqui.'} /> : (
            <><SubscriberList rows={rows.map(r => ({ id: r.id, email: r.email, source: r.source ? (SOURCE[r.source] ?? r.source) : null, createdAt: r.createdAt.toISOString() }))} />
              {total > MESSAGES_PAGE && <div className="border-t border-gray-100"><Pagination page={page} pageSize={MESSAGES_PAGE} total={total} /></div>}</>
          )}
        </Card>
      </Page>
    );
  }

  const [{ page, unreadOnly, rows, total, unread, all }, subs] = await Promise.all([listMessages(sp), newsletterStats({ page: '1', q: '' })]);
  const href = (patch: Record<string, string | number | null>) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries({ ver: unreadOnly ? 'nao-lidas' : null, q: sp.q ?? null, page: page > 1 ? page : null, id: null, ...patch }))
      if (v != null && v !== '') q.set(k, String(v));
    const s = q.toString();
    return `/admin/mensagens/${s ? `?${s}` : ''}`;
  };
  const wantedId = sp.id && /^\d+$/.test(sp.id) ? Number(sp.id) : null;
  const sel = wantedId ? (rows.find(x => x.id === wantedId) ?? (await getMessage(wantedId))) : (rows[0] ?? null);
  const sender = sel ? await senderSummary(sel.email) : null;
  const idx = sel ? rows.findIndex(x => x.id === sel.id) : -1;
  const prev = idx > 0 ? rows[idx - 1] : null;
  const next = idx >= 0 ? rows[idx + 1] ?? null : rows[0] ?? null;
  const nextHref = next && next.id !== sel?.id ? href({ id: next.id }) : null;

  return (
    <Page width="wide">
      <PageHeader title="Mensagens" description="O que as clientes mandaram pelo site e quem quer receber novidades por e-mail." />
      <InboxShell explicit={wantedId != null} backHref={href({})} prevHref={prev ? href({ id: prev.id }) : null} nextHref={nextHref}
        toolbar={<>
          <div className="border-b border-gray-100 px-2 pt-1"><ViewTabs current="mensagens" tabs={tabs(unread, subs.all)} /></div>
          <div className="flex items-center gap-2 border-b border-gray-100 px-3 py-2.5">
            <SearchInput placeholder="Buscar nome, e-mail ou texto" className="min-w-0 flex-1" />
          </div>
          <div className="flex gap-1 border-b border-gray-100 px-3 py-1.5 text-xs">
            {[{ v: null, l: `Todas (${all})` }, { v: 'nao-lidas', l: `Não lidas (${unread})` }].map(o => {
              const on = (o.v === 'nao-lidas') === unreadOnly;
              return <Link key={o.l} scroll={false} href={href({ ver: o.v, page: null })} className={'rounded-full px-2.5 py-1 font-medium ' + (on ? 'bg-gray-900 text-white' : 'text-gray-600 hover:bg-gray-100')}>{o.l}</Link>;
            })}
          </div>
        </>}
        footer={total > MESSAGES_PAGE ? <div className="border-t border-gray-100"><Pagination page={page} pageSize={MESSAGES_PAGE} total={total} /></div> : undefined}
        list={rows.length === 0 ? (
          <EmptyState compact icon={Inbox} title={sp.q ? 'Nada encontrado' : unreadOnly ? 'Você leu tudo!' : 'Caixa vazia'}
            description={sp.q ? 'Tente outra busca.' : unreadOnly ? 'Nenhuma mensagem nova.' : 'O que as clientes mandarem pelo formulário "Fale conosco" aparece aqui.'} />
        ) : (
          <div>
            {rows.map(x => (
              <InboxItem key={x.id} href={href({ id: x.id })} active={sel?.id === x.id} unread={!x.isRead} leading={<Avatar name={x.name} size={32} />}>
                <span className="flex items-center justify-between gap-2">
                  <span className={'truncate text-[13px] ' + (!x.isRead ? 'font-semibold text-gray-900' : 'font-medium text-gray-700')}>{x.name}</span>
                  <span className="shrink-0 text-[11px] text-gray-400">{fmtRelative(x.createdAt)}</span>
                </span>
                <span className={'mt-0.5 line-clamp-2 block text-xs ' + (!x.isRead ? 'text-gray-700' : 'text-gray-500')}>{x.message}</span>
              </InboxItem>
            ))}
          </div>
        )}
        pane={sel ? <MessagePane key={sel.id} explicit={wantedId != null} m={{ ...sel, createdAt: sel.createdAt.toISOString() }} sender={sender} afterHref={nextHref ?? href({})} /> : (
          <EmptyState icon={Inbox} title="Nenhuma mensagem aberta" description="Escolha uma mensagem na lista para ler aqui." />
        )} />
    </Page>
  );
}

function tabs(unread: number, subs: number) {
  return [
    { value: 'mensagens', label: 'Fale conosco', count: unread, href: '/admin/mensagens/' },
    { value: 'newsletter', label: 'Newsletter', count: subs, href: '/admin/mensagens/?aba=newsletter' },
  ];
}
