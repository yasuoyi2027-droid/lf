'use client';
import { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { FileUp } from 'lucide-react';
import { importReviewsAction } from '@/lib/admin/actions/reviews';
import { parseReviews } from '@/lib/reviews-import';
import { Card, CardTitle, Field, Layout, Stars, inputCls, selectCls, textareaCls } from '../ui/basic';
import { Button, useRunAction } from '../ui/controls';
import type { PickerProduct } from '../ui/product-picker';

const EXAMPLE = 'nota;nome;comentário;data\n5;Ana;(cole aqui o comentário da cliente);10/12/2026';

export function ReviewImport({ products }: { products: PickerProduct[] }) {
  const { run, pending } = useRunAction();
  const file = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const [productId, setProductId] = useState('');
  const [source, setSource] = useState('');
  const [done, setDone] = useState<{ added: number; repeated: number; noProduct: number } | null>(null);
  const r = useMemo(() => (text.trim() ? parseReviews(text) : null), [text]);
  const ready = !!r?.rows.length && source.trim().length >= 2 && (!!productId || r.hasProduct);
  const many = (n: number) => `${n} ${n === 1 ? 'avaliação' : 'avaliações'}`;
  return (
    <Layout
      main={<>
        <Card>
          <CardTitle description="Cole do Excel ou do Google Planilhas, ou envie um arquivo CSV.">1. As avaliações</CardTitle>
          <textarea value={text} onChange={e => { setText(e.target.value); setDone(null); }} rows={9} spellCheck={false} aria-label="Avaliações" placeholder={EXAMPLE} className={textareaCls + ' font-mono text-[12px]'} />
          <Button className="mt-2" onClick={() => file.current?.click()}><FileUp className="h-4 w-4" /> Enviar arquivo CSV</Button>
          <input ref={file} type="file" accept=".csv,.tsv,.txt,text/csv" className="hidden" onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (f && f.size < 5_000_000) { setText(await f.text()); setDone(null); } }} />
          {r?.error && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-[13px] text-red-800" role="alert">{r.error}</p>}
        </Card>
        <Card>
          <CardTitle>2. De onde vieram e de qual peça são</CardTitle>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="De onde vieram" htmlFor="ri-s" hint="Aparece na loja em uma linha só, embaixo da nota."><input id="ri-s" className={inputCls} maxLength={40} value={source} onChange={e => setSource(e.target.value)} placeholder="Ex.: Fornecedor, Shopee" /></Field>
            <Field label="Peça" htmlFor="ri-p" hint={r?.hasProduct ? 'Sua tabela já tem a coluna produto. Escolha só para mandar todas para uma peça.' : undefined}>
              <select id="ri-p" className={selectCls + ' w-full'} value={productId} onChange={e => setProductId(e.target.value)}><option value="">{r?.hasProduct ? 'Usar a coluna produto' : 'Escolha a peça'}</option>{products.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}</select>
            </Field>
          </div>
        </Card>
        {!!r?.rows.length && (
          <Card>
            <CardTitle description={r.skipped.length ? `${r.skipped.length} ${r.skipped.length === 1 ? 'linha ficou' : 'linhas ficaram'} de fora: ${r.skipped.slice(0, 4).map(s => `linha ${s.line} (${s.why})`).join(', ')}${r.skipped.length > 4 ? '…' : ''}` : undefined}>3. Confira: {many(r.rows.length)}</CardTitle>
            <ul className="divide-y divide-gray-100">
              {r.rows.slice(0, 6).map((x, i) => (
                <li key={i} className="py-2.5 text-[13px]"><span className="flex items-center gap-2"><Stars value={x.rating} size={13} /><b className="text-gray-900">{x.name}</b>{x.date && <span className="text-xs text-gray-500">{new Date(x.date).toLocaleDateString('pt-BR', { timeZone: 'UTC' })}</span>}{r.hasProduct && !productId && <span className="truncate text-xs text-gray-500">{x.productRef}</span>}</span><p className="mt-0.5 line-clamp-2 text-gray-600">{x.body}</p></li>
              ))}
            </ul>
            {r.rows.length > 6 && <p className="mt-1 text-xs text-gray-500">e mais {r.rows.length - 6}</p>}
            <Button variant="primary" className="mt-4" loading={pending} disabled={!ready} onClick={() => run(() => importReviewsAction({ source, productId: productId ? Number(productId) : null, rows: r.rows }), { success: false, onSuccess: d => { if (d) { setDone(d); setText(''); } } })}>Importar {many(r.rows.length)}</Button>
            {!ready && <p className="mt-2 text-xs text-gray-500">Preencha de onde vieram e a peça.</p>}
          </Card>
        )}
        {done && (
          <Card className="border-emerald-200 bg-emerald-50 text-sm text-emerald-900">
            <b>{many(done.added)} {done.added === 1 ? 'entrou' : 'entraram'} para aprovação.</b>{' '}
            {done.repeated > 0 && <p>{done.repeated} já existiam e não foram repetidas.</p>}
            {done.noProduct > 0 && <p>{done.noProduct} ficaram de fora: não achamos a peça na loja.</p>}
            <Link href="/admin/avaliacoes/" className="mt-1 inline-block font-semibold underline">Ver e aprovar</Link>
          </Card>
        )}
      </>}
      aside={<Card>
        <CardTitle>Como funciona</CardTitle>
        <ul className="list-disc space-y-2 pl-4 text-[13px] leading-relaxed text-gray-700">
          <li>Use só avaliações de verdade, da mesma peça. Inventar avaliação é propaganda enganosa (Código do Consumidor) e pode derrubar sua conta de anúncios.</li>
          <li>A loja mostra a origem, por exemplo “Fornecedor”, e só o primeiro nome.</li>
          <li>“Compra verificada” aparece só para quem comprou aqui.</li>
          <li>Nada aparece na loja antes de você aprovar.</li>
        </ul>
      </Card>} />
  );
}
