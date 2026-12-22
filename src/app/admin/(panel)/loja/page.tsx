import type { Metadata } from 'next';
import Link from 'next/link';
import { count } from 'drizzle-orm';
import { ArrowRight, ExternalLink, FileText, ListTree, Paintbrush } from 'lucide-react';
import { requireAdmin } from '@/lib/auth';
import { db, schema } from '@/lib/db';
import { readDraftForEditor } from '@/lib/theme/store';
import { PageHeader } from '@/components/admin/ui/basic';

export const metadata: Metadata = { title: 'Loja online' };

export default async function LojaIndex() {
  await requireAdmin();
  const [{ draft, published }, [{ n: pages }]] = await Promise.all([
    readDraftForEditor(),
    db.select({ n: count() }).from(schema.pages),
  ]);
  const pending = JSON.stringify(draft) !== JSON.stringify(published);
  const parts = published.home.filter(s => s.visible).length;
  return (
    <>
      <PageHeader title="Loja online" description="Tudo o que a sua cliente vê no site." />
      <Link href="/admin/editor/" className="group relative block overflow-hidden rounded-2xl bg-[#1f1f1f] p-6 text-white shadow-[0_10px_30px_-12px_rgba(0,0,0,.45)] transition hover:-translate-y-0.5 sm:p-8">
        <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-[#dcaeb5]/30 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-24 right-24 h-56 w-56 rounded-full bg-[#f2b8c6]/20 blur-3xl" />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
          <span className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-white/10"><Paintbrush className="h-8 w-8" /></span>
          <div className="min-w-0 flex-1">
            <p className="text-xl font-semibold sm:text-2xl">Personalizar loja</p>
            <p className="mt-1 max-w-xl text-[15px] leading-relaxed text-white/75">
              Troque fotos, textos, cores e a ordem das partes vendo a loja de verdade. Nada muda para as clientes até você clicar em <b className="text-white">Publicar</b>.
            </p>
            <p className="mt-3 flex flex-wrap gap-2 text-xs text-white/70">
              <span className="rounded-full bg-white/10 px-2.5 py-1">{parts} partes na página inicial</span>
              {pending && <span className="rounded-full bg-amber-300/20 px-2.5 py-1 text-amber-100">Há mudanças ainda não publicadas</span>}
            </p>
          </div>
          <span className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-white px-6 text-[15px] font-semibold text-gray-900 transition group-hover:gap-3">
            Abrir o editor <ArrowRight className="h-5 w-5" />
          </span>
        </div>
      </Link>

      <div className="mt-5 grid gap-4 sm:grid-cols-3">
        <Link href="/admin/loja/paginas/" className="flex items-start gap-3 rounded-xl border border-gray-200 bg-white p-5 transition hover:border-gray-300 hover:shadow-sm">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-[#dcaeb5]/20 text-[#7a2e3f]"><FileText className="h-5 w-5" /></span>
          <span><span className="block font-semibold text-gray-900">Páginas</span><span className="block text-sm text-gray-500">Trocas, perguntas frequentes, guia de medidas… ({pages})</span></span>
        </Link>
        <Link href="/admin/loja/menus/" className="flex items-start gap-3 rounded-xl border border-gray-200 bg-white p-5 transition hover:border-gray-300 hover:shadow-sm">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-[#dcaeb5]/20 text-[#7a2e3f]"><ListTree className="h-5 w-5" /></span>
          <span><span className="block font-semibold text-gray-900">Menus</span><span className="block text-sm text-gray-500">Links do topo e do rodapé da loja.</span></span>
        </Link>
        <a href="/" target="_blank" rel="noreferrer" className="flex items-start gap-3 rounded-xl border border-gray-200 bg-white p-5 transition hover:border-gray-300 hover:shadow-sm">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-[#dcaeb5]/20 text-[#7a2e3f]"><ExternalLink className="h-5 w-5" /></span>
          <span><span className="block font-semibold text-gray-900">Ver a loja</span><span className="block text-sm text-gray-500">Abre o site como as clientes veem.</span></span>
        </a>
      </div>
    </>
  );
}
