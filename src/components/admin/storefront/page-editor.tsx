'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Trash2 } from 'lucide-react';
import { deletePageAction, savePageAction, type PageInput } from '@/lib/admin/actions/storefront';
import { slugify } from '@/lib/admin/format';
import { Card, CardTitle, Field, inputCls, textareaCls } from '../ui/basic';
import { Button, Switch, useRunAction } from '../ui/controls';
import { useConfirm } from '../ui/feedback';
import { RichText } from '../ui/editors';
import { useUnsavedGuard } from '../catalog/save-bar';

export function PageEditor({ initial }: { initial: PageInput }) {
  const [p, setP] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [touched, setTouched] = useState(!!initial.id);
  useUnsavedGuard(JSON.stringify(p) !== JSON.stringify(saved)); // warn before leaving with unsaved text
  const { run, pending } = useRunAction();
  const confirm = useConfirm();
  const router = useRouter();
  const set = <K extends keyof PageInput>(k: K, v: PageInput[K]) => setP(s => ({ ...s, [k]: v }));
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 lg:gap-5">
      <div className="space-y-4 lg:col-span-2">
        <Card>
          <div className="space-y-4">
            <Field label="Título" htmlFor="pg-title"><input id="pg-title" value={p.title} onChange={e => { set('title', e.target.value); if (!touched) set('handle', slugify(e.target.value)); }} className={inputCls} /></Field>
            <Field label="Conteúdo"><RichText value={p.bodyHtml} onChange={v => set('bodyHtml', v)} minHeight={320} /></Field>
          </div>
        </Card>
        <Card>
          <CardTitle>SEO</CardTitle>
          <div className="space-y-3">
            <Field label="Título para o Google" htmlFor="pg-seot"><input id="pg-seot" value={p.seoTitle ?? ''} onChange={e => set('seoTitle', e.target.value || null)} className={inputCls} placeholder={p.title} /></Field>
            <Field label="Descrição para o Google" htmlFor="pg-seod"><textarea id="pg-seod" value={p.seoDescription ?? ''} onChange={e => set('seoDescription', e.target.value || null)} className={textareaCls} rows={2} /></Field>
          </div>
        </Card>
      </div>
      <div className="space-y-4">
        <Card>
          <div className="space-y-4">
            <Switch checked={p.isVisible} onChange={v => set('isVisible', v)} label="Visível na loja" />
            <Field label="Endereço" htmlFor="pg-handle" hint={`A página fica em /${p.handle || 'endereco'}/`}>
              <input id="pg-handle" value={p.handle} onChange={e => { setTouched(true); set('handle', e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-')); }} className={inputCls} />
            </Field>
          </div>
        </Card>
        <div className="flex flex-col gap-2">
          <Button variant="primary" loading={pending} onClick={() => run(() => savePageAction(p), { onSuccess: id => { const next = { ...p, id: p.id ?? id ?? undefined }; setP(next); setSaved(next); if (!p.id && id) router.replace(`/admin/loja/paginas/${id}/`); } })}>{p.id ? 'Salvar página' : 'Criar página'}</Button>
          {p.id && <Button className="text-red-600 hover:bg-red-50" onClick={async () => { if (await confirm({ title: 'Excluir página?', confirmLabel: 'Excluir', danger: true })) run(() => deletePageAction(p.id!), { onSuccess: () => router.push('/admin/loja/paginas/') }); }}><Trash2 className="h-4 w-4" /> Excluir página</Button>}
        </div>
      </div>
    </div>
  );
}
