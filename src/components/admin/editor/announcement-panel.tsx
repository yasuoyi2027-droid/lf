'use client';
// "Barra de anúncio": phrases, how they move, colors and size.
import { useState } from 'react';
import { Reorder, motion, useDragControls, type TargetAndTransition } from 'motion/react';
import { GripVertical, Megaphone, Plus, Trash2 } from 'lucide-react';
import { ANN_ANIMATIONS, ANN_EFFECTS, ANN_MAX, ANN_SEPARATORS, newId, type AnnPhrase, type Announcement } from '@/lib/theme/schema';
import { PanelHeader, swatchesOf, useGlobal, type PanelCtx } from './panels';
import { LinkPicker } from './pickers';
import { ColorPicker, FieldShell, Segmented, Slider, TextInput, Toggle, cx } from './ui';

/** letters that fit on one line of a phone */
const ONE_LINE = 52;

export function AnnouncementPanel({ c }: { c: PanelCtx }) {
  const { g, set } = useGlobal(c);
  const a = g.announcement;
  const put = (p: Partial<Announcement>, key: string) => set('announcement', { ...a, ...p }, `ann.${key}`);
  const change = (id: string, p: Partial<AnnPhrase>) => put({ items: a.items.map(x => (x.id === id ? { ...x, ...p } : x)) }, `${Object.keys(p)[0]}.${id}`);
  // the second phrase only makes sense moving: turn an animation on when there is none
  const add = () => put({ items: [...a.items, { id: newId(), text: '', link: '' }], ...(a.items.length === 1 && a.animation === 'none' ? { animation: 'up' as const } : {}) }, 'add');
  const filled = a.items.filter(x => x.text.trim()).length;
  const ticker = a.animation === 'marquee';
  return (
    <div className="pb-28">
      <PanelHeader title="Barra de anúncio" sub="Faixa fina no topo de todas as páginas" icon={Megaphone} onBack={() => { c.show(null); c.go({ k: 'root' }); }} />
      <div className="space-y-6 p-4">
        <Toggle checked={a.enabled} onChange={v => put({ enabled: v }, 'enabled')} label="Mostrar a barra" />
        {a.enabled && (
          <>
            <div>
              <p className="mb-2 text-[14px] font-semibold text-gray-900">Frases <span className="font-normal text-gray-400">({a.items.length} de {ANN_MAX})</span></p>
              <Reorder.Group axis="y" values={a.items} onReorder={(l: AnnPhrase[]) => put({ items: l }, 'order')} className="space-y-2.5">
                {a.items.map((p, i) => <PhraseCard key={p.id} p={p} i={i} many={a.items.length > 1} onChange={x => change(p.id, x)} onShow={on => c.show(on ? p.id : null)}
                  onRemove={() => { c.show(null); put({ items: a.items.filter(x => x.id !== p.id) }, 'remove'); }} />)}
              </Reorder.Group>
              {a.items.length < ANN_MAX && (
                <button type="button" onClick={add} className="mt-2.5 flex h-12 w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-gray-200 text-[14px] font-semibold text-[#66253a] hover:border-[#7a2e3f] hover:bg-[#dcaeb5]/10">
                  <Plus className="h-4 w-4" /> Adicionar frase
                </button>
              )}
              <p className="mt-2 text-[12px] leading-snug text-gray-500">{a.items.length > 1 ? 'Arraste pelos pontinhos para mudar a ordem. ' : ''}Sem nenhuma frase, a barra mostra só a cor.</p>
            </div>

            {filled > 0 && <>
              <FieldShell label="Animação" help={ticker ? 'As frases passam andando, uma atrás da outra.' : a.animation === 'none' ? (filled > 1 ? 'As frases trocam sem movimento.' : 'A frase fica parada.') : filled > 1 ? 'É assim que uma frase dá lugar à outra.' : 'A frase repete a animação de tempo em tempo.'}>
                <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Animação">
                  {ANN_ANIMATIONS.map(o => (
                    <button key={o.value} type="button" role="radio" aria-checked={a.animation === o.value} onClick={() => put({ animation: o.value }, 'animation')}
                      className={cx('overflow-hidden rounded-xl border-2 text-[13px] font-semibold transition', a.animation === o.value ? 'border-[#7a2e3f] text-[#5a1f2d]' : 'border-gray-200 text-gray-600 hover:border-gray-300')}>
                      <Demo kind={o.value} bg={a.bg} color={a.color} />
                      <span className="block py-2">{o.label}</span>
                    </button>
                  ))}
                </div>
              </FieldShell>

              {ticker ? <>
                <FieldShell label="Velocidade"><Segmented value={a.speed} onChange={v => put({ speed: v as Announcement['speed'] }, 'speed')} options={[{ value: 'slow', label: 'Devagar' }, { value: 'normal', label: 'Normal' }, { value: 'fast', label: 'Rápido' }]} /></FieldShell>
                <FieldShell label="Símbolo entre as frases"><Segmented value={a.separator} onChange={v => put({ separator: v as Announcement['separator'] }, 'separator')}
                  options={(['dot', 'star', 'heart', 'bar'] as const).map(k => ({ value: k, label: ANN_SEPARATORS[k] }))} /></FieldShell>
              </> : (filled > 1 || a.animation !== 'none') && (
                <FieldShell label={filled > 1 ? 'Tempo de cada frase' : 'Repetir a cada'}><Slider value={a.seconds} onChange={v => put({ seconds: v }, 'seconds')} min={2} max={15} unit="s" /></FieldShell>
              )}

              <FieldShell label="Efeito para chamar atenção"><Segmented value={a.effect} onChange={v => put({ effect: v as Announcement['effect'] }, 'effect')} options={ANN_EFFECTS.map(o => ({ ...o }))} /></FieldShell>
              <FieldShell label="Tamanho da letra" help="Frase comprida: a letra diminui para caber numa linha. Se não der, vira duas linhas no meio e a barra cresce junto.">
                <Segmented value={a.size} onChange={v => put({ size: v as Announcement['size'] }, 'size')} options={[{ value: 's', label: 'Pequena' }, { value: 'm', label: 'Normal' }, { value: 'l', label: 'Grande' }]} /></FieldShell>
              <Toggle checked={a.uppercase} onChange={v => put({ uppercase: v }, 'uppercase')} label="TUDO EM MAIÚSCULO" />
            </>}

            <FieldShell label="Cor da barra"><ColorPicker value={a.bg} onChange={v => put({ bg: v || '#2e1218' }, 'bg')} swatches={swatchesOf(g)} /></FieldShell>
            {filled > 0 && <>
              <FieldShell label="Segunda cor" help="Opcional. Mistura as duas cores na barra."><ColorPicker value={a.bg2} onChange={v => put({ bg2: v }, 'bg2')} swatches={swatchesOf(g)} allowEmpty emptyLabel="Nenhuma" /></FieldShell>
              <FieldShell label="Cor do texto"><ColorPicker value={a.color} onChange={v => put({ color: v || '#ffffff' }, 'color')} swatches={swatchesOf(g)} /></FieldShell>
              {filled > 1 && !ticker && <Toggle checked={a.arrows} onChange={v => put({ arrows: v }, 'arrows')} label="Setinhas dos lados" help="A cliente passa as frases tocando nelas." />}
              <Toggle checked={a.sticky} onChange={v => put({ sticky: v }, 'sticky')} label="Continuar na tela ao descer a página" help="Desligado, a barra some quando a cliente desce." />
            </>}
            <Toggle checked={a.showInstagram} onChange={v => put({ showInstagram: v }, 'ig')} label="Ícone do Instagram" help="Aparece no canto esquerdo da barra, só no computador." />
          </>
        )}
      </div>
    </div>
  );
}

function PhraseCard({ p, i, many, onChange, onShow, onRemove }: { p: AnnPhrase; i: number; many: boolean; onChange: (p: Partial<AnnPhrase>) => void; onShow: (on: boolean) => void; onRemove: () => void }) {
  const controls = useDragControls();
  const [link, setLink] = useState(!!p.link);
  const n = p.text.length;
  return (
    <Reorder.Item value={p} dragListener={false} dragControls={controls} layout="position" className="list-none" whileDrag={{ scale: 1.02, boxShadow: '0 12px 30px rgba(0,0,0,.15)' }}>
      <div className="rounded-2xl border border-gray-200 bg-white p-2.5 shadow-sm" onFocus={() => onShow(true)} onBlur={() => onShow(false)}>
        <div className="mb-1.5 flex items-center gap-1">
          {many && <button type="button" onPointerDown={e => controls.start(e)} className="grid h-9 w-7 shrink-0 cursor-grab touch-none place-items-center text-gray-300 hover:text-gray-500 active:cursor-grabbing" aria-label={`Arrastar frase ${i + 1}`}><GripVertical className="h-4 w-4" /></button>}
          <span className="flex-1 pl-1 text-[13px] font-semibold text-gray-700">Frase {i + 1}</span>
          <button type="button" onClick={onRemove} className="grid h-9 w-9 place-items-center rounded-lg text-gray-400 hover:bg-red-50 hover:text-red-600" aria-label={`Apagar frase ${i + 1}`}><Trash2 className="h-4 w-4" /></button>
        </div>
        <TextInput value={p.text} onChange={text => onChange({ text })} maxLength={160} placeholder="Ex.: Frete grátis para todo o Brasil" id={`ann-${p.id}`} />
        <div className="mt-2 flex items-center justify-between gap-2 px-1 text-[12px]">
          <span className={n > ONE_LINE ? 'text-amber-700' : 'text-gray-400'}>{n > ONE_LINE ? 'Comprida: pode usar 2 linhas no celular' : n ? 'Cabe numa linha' : 'Escreva a frase'}</span>
          {!link && <button type="button" onClick={() => setLink(true)} className="h-8 shrink-0 font-semibold text-[#66253a] hover:underline">+ Link</button>}
        </div>
        {link && <div className="mt-1.5"><p className="mb-1.5 px-1 text-[12px] text-gray-500">Ao tocar na frase, levar para:</p><LinkPicker value={p.link} onChange={l => { onChange({ link: l }); if (!l) setLink(false); }} /></div>}
      </div>
    </Reorder.Item>
  );
}

const LOOP: Record<string, TargetAndTransition> = {
  fade: { opacity: [0, 1, 1, 0] }, up: { opacity: [0, 1, 1, 0], y: [16, 0, 0, -16] }, side: { opacity: [0, 1, 1, 0], x: [40, 0, 0, -40] },
  zoom: { opacity: [0, 1, 1, 0], scale: [0.4, 1, 1, 1.2] }, flip: { opacity: [0, 1, 1, 0], rotateX: [90, 0, 0, -90] },
  type: { clipPath: ['inset(0 100% 0 0)', 'inset(0 0% 0 0)', 'inset(0 0% 0 0)', 'inset(0 0% 0 0)'] }, marquee: { x: [90, -90] },
};

function Demo({ kind, bg, color }: { kind: string; bg: string; color: string }) {
  return (
    <span className="grid h-9 place-items-center overflow-hidden text-[11px] font-bold" style={{ background: bg, color, perspective: 200 }} aria-hidden>
      {LOOP[kind] ? <motion.span key={kind} animate={LOOP[kind]} transition={{ duration: kind === 'marquee' ? 3.2 : 2.6, repeat: Infinity, ease: kind === 'marquee' ? 'linear' : 'easeOut', ...(kind === 'marquee' ? {} : { times: [0, 0.25, 0.8, 1] }) }}>Frete grátis</motion.span>
        : <span>Frete grátis</span>}
    </span>
  );
}
