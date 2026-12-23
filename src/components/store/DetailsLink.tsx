'use client';
import Link from 'next/link';
import { FileText, MessageCircle } from 'lucide-react';
import { openChat } from './ChatWidget';
import { useStore } from './StoreProvider';

const CLS = 'inline-flex min-h-10 items-center gap-2 border-0 bg-transparent p-0 text-[13px] font-semibold underline underline-offset-4';
const ACTION = { color: 'var(--action)' };

/** Quick view only: opens the product page, where the description is. */
export function DetailsLink({ href }: { href: string }) {
  return <Link href={href} className={CLS} style={ACTION}><FileText className="size-4" aria-hidden />Ver mais detalhes</Link>;
}

export function AskAboutPiece() {
  const { chat } = useStore();
  const inner = <><MessageCircle className="size-4" aria-hidden />Ficou com dúvida? Fale com a gente</>;
  return <p className="m-0 mt-4">{chat ? <button type="button" onClick={openChat} className={CLS} style={ACTION}>{inner}</button> : <Link href="/contato/" className={CLS} style={ACTION}>{inner}</Link>}</p>;
}
