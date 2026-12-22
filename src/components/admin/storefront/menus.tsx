'use client';
import { useEffect, useState } from 'react';
import { AnimatePresence, Reorder, motion, useDragControls } from 'motion/react';
import { ChevronRight, CornerDownRight, GripVertical, IndentDecrease, IndentIncrease, Plus, Trash2 } from 'lucide-react';
import type { MenuItem } from '@/lib/settings';
import { saveMenusNowAction } from '@/lib/theme/actions';
import { Card, CardTitle, Field, cx, inputCls } from '../ui/basic';
import { Button, useRunAction } from '../ui/controls';
import { LinkPicker } from './link-picker';
import { useUnsavedGuard } from '../catalog/save-bar';

type Node = { key: string; title: string; url: string; children: Node[] };
const uid = () => Math.random().toString(36).slice(2, 10);
const toNodes = (items: MenuItem[]): Node[] => items.map(i => ({ key: uid(), title: i.title, url: i.url, children: toNodes(i.children ?? []) }));
const toItems = (nodes: Node[]): MenuItem[] => nodes.map(n => ({ title: n.title.trim(), url: n.url.trim(), children: toItems(n.children) }));

export function MenusEditor({ header, footer }: { header: MenuItem[]; footer: { title: string; items: MenuItem[] } }) {
  const [headerDirty, setHeaderDirty] = useState(false);
  const [footerDirty, setFooterDirty] = useState(false);
  useUnsavedGuard(headerDirty || footerDirty); // warn before leaving with unsaved menu changes
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-5 xl:gap-5">
      <div className="xl:col-span-3"><HeaderMenu initial={header} onDirty={setHeaderDirty} /></div>
      <div className="xl:col-span-2"><FooterMenu initial={footer} onDirty={setFooterDirty} /></div>
    </div>
  );
}

function HeaderMenu({ initial, onDirty }: { initial: MenuItem[]; onDirty: (d: boolean) => void }) {
  const [nodes, setNodes] = useState(() => toNodes(initial));
  const [saved, setSaved] = useState(() => JSON.stringify(toItems(toNodes(initial))));
  const { run, pending } = useRunAction();
  const dirty = JSON.stringify(toItems(nodes)) !== saved;
  useEffect(() => onDirty(dirty), [dirty, onDirty]);
  return (
    <Card>
      <CardTitle description="Até 3 níveis. Arraste para ordenar; use as setas para colocar um item dentro do anterior.">Menu principal (topo)</CardTitle>
      <MenuLevel nodes={nodes} onChange={setNodes} level={0} maxLevel={2} />
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-4">
        <Button size="sm" onClick={() => setNodes([...nodes, { key: uid(), title: '', url: '', children: [] }])}><Plus className="h-4 w-4" /> Adicionar item</Button>
        <div className="flex gap-2">
          {dirty && <Button onClick={() => setNodes(toNodes(JSON.parse(saved)))}>Descartar</Button>}
          <Button variant="primary" loading={pending} disabled={!dirty} onClick={() => { const items = toItems(nodes); run(() => saveMenusNowAction({ header: items }), { onSuccess: () => setSaved(JSON.stringify(items)) }); }}>Salvar menu</Button>
        </div>
      </div>
    </Card>
  );
}

function FooterMenu({ initial, onDirty }: { initial: { title: string; items: MenuItem[] }; onDirty: (d: boolean) => void }) {
  const [title, setTitle] = useState(initial.title);
  const [nodes, setNodes] = useState(() => toNodes(initial.items));
  const [saved, setSaved] = useState(() => JSON.stringify({ title: initial.title.trim(), items: toItems(toNodes(initial.items)) }));
  const { run, pending } = useRunAction();
  const value = { title: title.trim(), items: toItems(nodes) };
  const dirty = JSON.stringify(value) !== saved;
  useEffect(() => onDirty(dirty), [dirty, onDirty]);
  return (
    <Card>
      <CardTitle description="Lista simples de links no rodapé.">Menu do rodapé</CardTitle>
      <Field label="Título da coluna" htmlFor="ft-title" className="mb-4"><input id="ft-title" value={title} onChange={e => setTitle(e.target.value)} className={inputCls} /></Field>
      <MenuLevel nodes={nodes} onChange={setNodes} level={0} maxLevel={0} />
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-4">
        <Button size="sm" onClick={() => setNodes([...nodes, { key: uid(), title: '', url: '', children: [] }])}><Plus className="h-4 w-4" /> Adicionar link</Button>
        <div className="flex gap-2">
          {dirty && <Button onClick={() => { const v = JSON.parse(saved) as { title: string; items: MenuItem[] }; setTitle(v.title); setNodes(toNodes(v.items)); }}>Descartar</Button>}
          <Button variant="primary" loading={pending} disabled={!dirty} onClick={() => run(() => saveMenusNowAction({ footer: value }), { onSuccess: () => setSaved(JSON.stringify(value)) })}>Salvar rodapé</Button>
        </div>
      </div>
    </Card>
  );
}

function MenuLevel({ nodes, onChange, level, maxLevel, onOutdent }: { nodes: Node[]; onChange: (n: Node[]) => void; level: number; maxLevel: number; onOutdent?: (i: number) => void }) {
  const update = (i: number, n: Node) => onChange(nodes.map((x, j) => (j === i ? n : x)));
  const indent = (i: number) => {
    if (i === 0) return;
    const prev = nodes[i - 1];
    const next = nodes.filter((_, j) => j !== i);
    next[i - 1] = { ...prev, children: [...prev.children, nodes[i]] };
    onChange(next);
  };
  const outdentChild = (i: number, ci: number) => {
    const parent = nodes[i];
    const child = parent.children[ci];
    const next = [...nodes];
    next[i] = { ...parent, children: parent.children.filter((_, j) => j !== ci) };
    next.splice(i + 1, 0, child);
    onChange(next);
  };
  if (nodes.length === 0) return level === 0 ? <p className="rounded-lg border border-dashed border-gray-200 py-6 text-center text-sm text-gray-500">Nenhum item ainda.</p> : null;
  return (
    <Reorder.Group axis="y" values={nodes} onReorder={onChange} className={cx('space-y-2', level > 0 && 'mt-2 border-l-2 border-dashed border-gray-200 pl-3 sm:pl-5')}>
      {nodes.map((n, i) => (
        <MenuRow key={n.key} node={n} index={i} level={level} maxLevel={maxLevel} onChange={v => update(i, v)} onRemove={() => onChange(nodes.filter((_, j) => j !== i))}
          onIndent={i > 0 && level < maxLevel && depthOf(n) + level + 1 <= maxLevel ? () => indent(i) : undefined}
          onOutdent={onOutdent ? () => onOutdent(i) : undefined} onOutdentChild={ci => outdentChild(i, ci)} />
      ))}
    </Reorder.Group>
  );
}
const depthOf = (n: Node): number => (n.children.length ? 1 + Math.max(...n.children.map(depthOf)) : 0);

function MenuRow({ node, index, level, maxLevel, onChange, onRemove, onIndent, onOutdent, onOutdentChild }: {
  node: Node; index: number; level: number; maxLevel: number; onChange: (n: Node) => void; onRemove: () => void; onIndent?: () => void; onOutdent?: () => void; onOutdentChild: (ci: number) => void;
}) {
  const controls = useDragControls();
  const [open, setOpen] = useState(level === 0 && node.children.length > 0 && node.children.length < 8);
  void index;
  return (
    <Reorder.Item value={node} dragListener={false} dragControls={controls} className="list-none">
      <div className={cx('rounded-xl border border-gray-200 bg-white p-2.5 shadow-sm', level > 0 && 'bg-gray-50/60')}>
        <div className="flex items-center gap-1.5">
          <button type="button" onPointerDown={e => controls.start(e)} className="grid h-8 w-6 shrink-0 cursor-grab touch-none place-items-center rounded text-gray-300 hover:text-gray-500 active:cursor-grabbing" aria-label="Arrastar"><GripVertical className="h-4 w-4" /></button>
          {node.children.length > 0 ? (
            <button type="button" onClick={() => setOpen(o => !o)} className="grid h-8 w-6 shrink-0 place-items-center rounded text-gray-500 hover:bg-gray-100" aria-label={open ? 'Recolher' : 'Expandir'}>
              <ChevronRight className={cx('h-4 w-4 transition', open && 'rotate-90')} />
            </button>
          ) : level > 0 ? <CornerDownRight className="mx-1 h-3.5 w-3.5 shrink-0 text-gray-300" /> : null}
          <input value={node.title} onChange={e => onChange({ ...node, title: e.target.value })} placeholder="Nome (ex.: Vestidos)" className={inputCls + ' min-w-0 flex-1 font-medium'} aria-label="Nome do item" />
          <div className="flex shrink-0 items-center">
            {onOutdent && <button type="button" onClick={onOutdent} title="Tirar de dentro (subir um nível)" className="grid h-8 w-8 place-items-center rounded-lg text-gray-500 hover:bg-gray-100"><IndentDecrease className="h-4 w-4" /></button>}
            {onIndent && <button type="button" onClick={onIndent} title="Colocar dentro do item de cima" className="grid h-8 w-8 place-items-center rounded-lg text-gray-500 hover:bg-gray-100"><IndentIncrease className="h-4 w-4" /></button>}
            {level < maxLevel && <button type="button" onClick={() => { onChange({ ...node, children: [...node.children, { key: uid(), title: '', url: '', children: [] }] }); setOpen(true); }} title="Adicionar subitem" className="grid h-8 w-8 place-items-center rounded-lg text-gray-500 hover:bg-gray-100"><Plus className="h-4 w-4" /></button>}
            <button type="button" onClick={onRemove} title="Remover" className="grid h-8 w-8 place-items-center rounded-lg text-gray-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
          </div>
        </div>
        <div className={cx('mt-2', node.children.length > 0 || level > 0 ? 'pl-[3.25rem]' : 'pl-[1.875rem]')}>
          <LinkPicker value={node.url} onChange={url => onChange({ ...node, url })} onPick={t => { if (!node.title.trim()) onChange({ ...node, url: t.url, title: t.title }); }} />
        </div>
        {!open && node.children.length > 0 && <button type="button" onClick={() => setOpen(true)} className="ml-[3.25rem] mt-1.5 text-xs font-medium text-[#66253a] hover:underline">{node.children.length} subitem(ns)</button>}
        <AnimatePresence initial={false}>
          {open && node.children.length > 0 && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
              <MenuLevel nodes={node.children} onChange={children => onChange({ ...node, children })} level={level + 1} maxLevel={maxLevel} onOutdent={onOutdentChild} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </Reorder.Item>
  );
}
