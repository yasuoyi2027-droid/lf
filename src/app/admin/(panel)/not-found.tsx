import Link from 'next/link';
import { Compass, Home, Search } from 'lucide-react';
import { btn } from '@/components/admin/ui/basic';

export default function AdminNotFound() {
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center px-4 py-16 text-center sm:py-24">
      <div className="relative mb-6 grid h-32 w-32 place-items-center" aria-hidden>
        <span className="absolute inset-0 rounded-full bg-[#dcaeb5]/15" />
        <span className="absolute inset-4 rounded-full bg-[#dcaeb5]/25" />
        <span className="relative grid h-16 w-16 rotate-[-8deg] place-items-center rounded-2xl bg-white text-[#7a2e3f] shadow-lg ring-1 ring-[#dcaeb5]/50"><Compass className="h-8 w-8" strokeWidth={1.6} /></span>
        <span className="absolute -right-2 top-4 rounded-full bg-white px-2 py-0.5 text-xs font-bold text-gray-900 shadow ring-1 ring-gray-200">404</span>
      </div>
      <h1 className="text-xl font-semibold text-gray-900">Essa página não existe</h1>
      <p className="mt-2 text-sm leading-relaxed text-gray-500">O endereço pode estar errado ou a página foi apagada. Volte para o início ou use a busca no topo (Ctrl K).</p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Link href="/admin/" className={btn('primary')}><Home className="h-4 w-4" /> Voltar ao início</Link>
        <Link href="/admin/pedidos/" className={btn('secondary')}><Search className="h-4 w-4" /> Ver pedidos</Link>
      </div>
    </div>
  );
}
