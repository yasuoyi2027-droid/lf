'use client';
// Menu links editor (header: up to 3 levels, footer: 1 level). Drag to reorder, tap to open.
import { useState } from 'react';
import { AnimatePresence, Reorder, motion, useDragControls } from 'motion/react';
import { ChevronRight, GripVertical, Plus, Trash2 } from 'lucide-react';
import type { MenuItem } from '@/lib/theme/schema';
import { LinkPicker } from './pickers';
import { Btn, FieldShell, TextInput, cx } from './ui';

type Node = { key: string; title: string; url: string; children: Node[] };
const uid = () => Math.random().toString(36).slice(2, 9);
const toNodes = (items: MenuItem[]): Node[] => items.map(i => ({ key: uid(), title: i.title, url: i.url, children: toNodes(i.children ?? []) }));
const toItems = (nodes: Node[]): MenuItem[] => nodes.map(n => ({ title: n.title, url: n.url, children: toItems(n.children) }));

export function MenuEditor({ value, onChange, maxDepth }: { value: MenuItem[]; onChange: (v: MenuItem[]) => void; maxDepth: number }) {
  const [nodes, setNodes] = useState(() => toNodes(value));
  const [seen, setSeen] = useState(JSON.stringify(value));
  // undo / outside changes: rebuild the local tree
  if (JSON.stringify(value) !== seen) { setSeen(JSON.stringify(value)); if (JSON.stringify(toItems(nodes)) !== JSON.stringify(value)) setNodes(toNodes(value)); }
  const set = (n: Node[]) => { setNodes(n); const items = toItems(n); setSeen(JSON.stringify(items)); onChange(items); };
  return <Level nodes={nodes} onChange={set} depth={0} maxDepth={maxDepth} />;
}

function Level({ nodes, onChange, depth, maxDepth }: { nodes: Node[]; onChange: (n: Node[]) => void; depth: number; maxDepth: number }) {
  const add = () => onChange([...nodes, { key: uid(), title: 'Novo link', url: '/', children: [] }]);
  return (
    <div className={cx(depth > 0 && 'mt-3 border-l-2 border-dashed border-gray-200 pl-3')}>
      {nodes.length === 0 && depth === 0 && <p className="mb-2 rounded-xl border-2 border-dashed border-gray-200 py-5 text-center text-[14px] text-gray-500">Nenhum link ainda.</p>}
      <Reorder.Group axis="y" values={nodes} onReorder={onChange} className="space-y-2">
        {nodes.map((n, i) => (
          <Row key={n.key} node={n} depth={depth} maxDepth={maxDepth}
            onChange={v => onChange(nodes.map((x, j) => (j === i ? v : x)))} onRemove={() => onChange(nodes.filter((_, j) => j !== i))} />
        ))}
      </Reorder.Group>
      <button type="button" onClick={add} className="mt-2 flex h-11 w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-gray-200 text-[14px] font-semibold text-[#66253a] hover:border-[#7a2e3f] hover:bg-[#dcaeb5]/10">
        <Plus className="h-4 w-4" /> {depth === 0 ? 'Adicionar link' : 'Adicionar link dentro'}
      </button>
    </div>
  );
}

function Row({ node, depth, maxDepth, onChange, onRemove }: { node: Node; depth: number; maxDepth: number; onChange: (n: Node) => void; onRemove: () => void }) {
  const controls = useDragControls();
  const [open, setOpen] = useState(false);
  return (
    <Reorder.Item value={node} dragListener={false} dragControls={controls} className="list-none" whileDrag={{ scale: 1.02, boxShadow: '0 12px 30px rgba(0,0,0,.14)' }}>
      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="flex items-center gap-1 p-1.5">
          <button type="button" onPointerDown={e => controls.start(e)} className="grid h-10 w-8 shrink-0 cursor-grab touch-none place-items-center text-gray-300 hover:text-gray-500 active:cursor-grabbing" aria-label="Arrastar"><GripVertical className="h-4 w-4" /></button>
          <button type="button" onClick={() => setOpen(o => !o)} className="flex min-w-0 flex-1 items-center gap-2 rounded-lg px-1 py-2 text-left hover:bg-gray-50">
            <span className="min-w-0 flex-1 truncate text-[14px] font-semibold text-gray-900">{node.title || 'Sem nome'}</span>
            {node.children.length > 0 && <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-semibold text-gray-500">{node.children.length}</span>}
            <ChevronRight className={cx('h-4 w-4 text-gray-400 transition', open && 'rotate-90')} />
          </button>
        </div>
        <AnimatePresence initial={false}>
          {open && (
            <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} transition={{ duration: 0.22 }} className="overflow-hidden">
              <div className="space-y-4 border-t border-gray-100 p-3">
                <FieldShell label="Nome no menu"><TextInput value={node.title} onChange={title => onChange({ ...node, title })} maxLength={80} /></FieldShell>
                <FieldShell label="Leva para"><LinkPicker value={node.url} onChange={url => onChange({ ...node, url: url || '/' })} /></FieldShell>
                {depth < maxDepth && (
                  <div>
                    <p className="text-[13px] font-semibold text-gray-700">Links dentro deste (submenu)</p>
                    <Level nodes={node.children} onChange={children => onChange({ ...node, children })} depth={depth + 1} maxDepth={maxDepth} />
                  </div>
                )}
                <Btn variant="ghost" className="w-full text-red-600 hover:bg-red-50" onClick={onRemove}><Trash2 className="h-4 w-4" /> Remover link</Btn>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </Reorder.Item>
  );
}
