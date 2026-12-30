'use client';
// Left panel of the theme editor: the list of parts of the page and the forms that open from it.
import { useEffect, useRef, useState } from 'react';
import { Reorder, useDragControls } from 'motion/react';
import {
  ChevronDown, ChevronUp, Gift, History, MapPin, Share2, Shirt, Tag, CircleQuestionMark, CreditCard, Info, MoveRight, PartyPopper, RectangleHorizontal, ShieldCheck, Timer, Truck, ArrowDown, ArrowLeft, ArrowUp, BadgeCheck, Camera, ChevronRight, Columns2, Copy, Ellipsis, Eye, EyeOff, FileText, GalleryHorizontal, GripVertical, Image as ImageIcon,
  LayoutGrid, Mail, Megaphone, MessageCircle, Package, Palette, PanelBottom, PanelTop, Plus, ShoppingBag, ShoppingCart, SquarePlay, Star, Trash2, Type, type LucideIcon,
} from 'lucide-react';
import Image from 'next/image';
import {
  FIXED, fixedFields, fixedShown, isFixed, AREAS, AREA_KEYS, FONTS, SECTIONS, TEMPLATES, findSection, listOf, mapSection, withList, blockTitle, instagramUser, newId, sectionTitle, type Block, type ImageRef, type ListKey, type Section, type SectionType, type TemplateKey, type ThemeDoc,
} from '@/lib/theme/schema';
import { pageContentAction } from '@/lib/theme/actions';
import { useEditorData } from './context';
import { FieldList } from './fields';
import { MenuEditor } from './MenuEditor';
import { ImagePicker } from './pickers';
import { Btn, ColorPicker, FieldShell, Popover, RichText, TextArea, TextInput, Toggle, cx } from './ui';
import type { PageSel, View } from './types';

export const SECTION_ICON: Record<SectionType, LucideIcon> = {
  slideshow: GalleryHorizontal, services: BadgeCheck, 'product-carousel': ShoppingBag, 'collection-grid': LayoutGrid, 'image-with-text': Columns2,
  'rich-text': Type, 'image-banner': ImageIcon, video: SquarePlay, instagram: Camera, newsletter: Mail, testimonials: Star,
  faq: CircleQuestionMark, countdown: Timer, marquee: MoveRight, notice: Info, 'small-banner': RectangleHorizontal, benefits: ShieldCheck,
  'p-photos': ImageIcon, 'p-title': Type, 'p-rating': Star, 'p-price': Tag, 'p-options': Shirt, 'p-buy': ShoppingBag, 'p-pay': CreditCard, 'p-ship': Truck, 'p-trust': ShieldCheck,
  'p-kit': Gift, 'p-cep': MapPin, 'p-desc': FileText, 'p-share': Share2, 'p-reviews': Star, 'p-look': Shirt, 'p-related': LayoutGrid, 'p-complements': LayoutGrid, 'p-seen': History,
};
export const TEMPLATE_ICON: Record<TemplateKey, LucideIcon> = { product: Package, collection: LayoutGrid, cart: ShoppingCart, contact: MessageCircle, checkout: CreditCard, thanks: PartyPopper, tracking: Truck };

export type PanelCtx = {
  doc: ThemeDoc;
  update: (fn: (d: ThemeDoc) => ThemeDoc, key?: string) => void;
  go: (v: View, opts?: { scroll?: boolean }) => void;
  page: PageSel;
  hovered: string | null;
  hover: (id: string | null) => void;
  onAdd: (list: ListKey) => void;
  /** the preview shows this item (a phrase of the announcement bar) and waits on it; null lets it go */
  show: (id: string | null) => void;
};

/* ---------------- shared bits ---------------- */

export function PanelHeader({ title, sub, onBack, icon: Icon, actions }: { title: string; sub?: string; onBack: () => void; icon?: LucideIcon; actions?: React.ReactNode }) {
  return (
    <div className="sticky top-0 z-10 flex items-center gap-2 border-b border-gray-100 bg-white/95 px-2 py-2.5 backdrop-blur">
      <button onClick={onBack} className="flex h-11 items-center gap-1 rounded-xl px-2.5 text-[14px] font-semibold text-gray-700 hover:bg-gray-100" aria-label="Voltar">
        <ArrowLeft className="h-5 w-5" />
      </button>
      {Icon && <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#dcaeb5]/25 text-[#5a1f2d]"><Icon className="h-[18px] w-[18px]" /></span>}
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-bold text-gray-900">{title}</p>
        {sub && <p className="truncate text-[12px] text-gray-500">{sub}</p>}
      </div>
      {actions}
    </div>
  );
}

function GroupTitle({ children }: { children: React.ReactNode }) {
  return <p className="px-3 pb-1.5 pt-5 text-[12px] font-bold uppercase tracking-wider text-gray-400">{children}</p>;
}

function Row({ icon: Icon, label, sub, onClick, hidden, onEye, active, onHover, handle, menu }: {
  icon: LucideIcon; label: string; sub?: string; onClick: () => void; hidden?: boolean; onEye?: () => void; active?: boolean; onHover?: (on: boolean) => void;
  handle?: React.ReactNode; menu?: React.ReactNode;
}) {
  return (
    <div onMouseEnter={() => onHover?.(true)} onMouseLeave={() => onHover?.(false)}
      className={cx('group flex items-center gap-1 rounded-2xl pr-1 transition', active ? 'bg-blue-50 ring-1 ring-blue-200' : 'hover:bg-gray-50')}>
      {handle}
      <button onClick={onClick} className={cx('flex min-h-14 min-w-0 flex-1 items-center gap-2.5 py-2 text-left', !handle && 'pl-2')}>
        <span className={cx('grid h-10 w-10 shrink-0 place-items-center rounded-xl transition', hidden ? 'bg-gray-100 text-gray-300' : 'bg-[#dcaeb5]/25 text-[#5a1f2d]')}><Icon className="h-5 w-5" /></span>
        <span className="min-w-0 flex-1">
          <span title={label} className={cx('block truncate text-[15px] font-semibold', hidden ? 'text-gray-400 line-through decoration-gray-300' : 'text-gray-900')}>{label}</span>
          {(sub || hidden) && <span className="block truncate text-[12px] text-gray-500">{hidden ? 'Escondida — as clientes não veem' : sub}</span>}
        </span>
      </button>
      {onEye && (
        <button onClick={onEye} title={hidden ? 'Mostrar na loja' : 'Esconder da loja'} aria-label={hidden ? 'Mostrar na loja' : 'Esconder da loja'}
          className={cx('grid h-10 w-8 shrink-0 place-items-center rounded-xl text-gray-400 transition hover:bg-white hover:text-gray-800 hover:shadow-sm', !hidden && 'sm:opacity-0 sm:group-hover:opacity-100')}>
          {hidden ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
        </button>
      )}
      {menu}
      {!onEye && !menu && <ChevronRight className="mr-2 h-4 w-4 shrink-0 text-gray-300" />}
    </div>
  );
}

function MoreMenu({ items }: { items: { label: string; icon: LucideIcon; onClick: () => void; danger?: boolean; disabled?: boolean }[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button ref={ref} onClick={() => setOpen(o => !o)} aria-label="Mais opções" title="Mais opções"
        className="grid h-10 w-8 shrink-0 place-items-center rounded-xl text-gray-400 hover:bg-white hover:text-gray-800 hover:shadow-sm"><Ellipsis className="h-5 w-5" /></button>
      <Popover anchor={ref} open={open} onClose={() => setOpen(false)} width={220}>
        <div className="p-1.5">
          {items.map(i => (
            <button key={i.label} disabled={i.disabled} onClick={() => { setOpen(false); i.onClick(); }}
              className={cx('flex h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-[14px] font-medium disabled:opacity-35', i.danger ? 'text-red-600 hover:bg-red-50' : 'text-gray-700 hover:bg-gray-50')}>
              <i.icon className="h-4 w-4" />{i.label}
            </button>
          ))}
        </div>
      </Popover>
    </>
  );
}

/* ---------------- root: the list of parts ---------------- */

const PAGE_PART: Record<Exclude<PageSel['kind'], 'home' | 'page'>, TemplateKey> = { product: 'product', collection: 'collection', cart: 'cart', contact: 'contact', checkout: 'checkout', thanks: 'thanks', tracking: 'tracking' };

export function RootPanel(c: PanelCtx) {
  const { doc, update, go, page, hovered, hover } = c;
  const g = doc.global;
  const sel = (id: string) => hovered === id;
  const bare = page.kind === 'checkout' || page.kind === 'thanks'; // these pages have their own simple header and footer
  return (
    <div className="px-2 pb-28">
      {!bare && <>
      <GroupTitle>Topo da loja</GroupTitle>
      <Row icon={Megaphone} label="Barra de anúncio" sub={g.announcement.items.map(x => x.text.trim()).filter(Boolean).join(' · ') || 'Faixa fina no topo'} hidden={!g.announcement.enabled}
        onEye={() => update(d => ({ ...d, global: { ...d.global, announcement: { ...d.global.announcement, enabled: !d.global.announcement.enabled } } }))}
        onClick={() => go({ k: 'announcement' }, { scroll: true })} active={sel('announcement')} onHover={on => hover(on ? 'announcement' : null)} />
      <Row icon={PanelTop} label="Cabeçalho e menu" sub="Logo e links do topo" onClick={() => go({ k: 'header' }, { scroll: true })} active={sel('header')} onHover={on => hover(on ? 'header' : null)} />
      </>}

      {page.kind === 'home' ? (
        <>
          <PartsList c={c} list="home" title="Partes da página inicial" empty="A página está vazia. Adicione a primeira parte!" tour />
        </>
      ) : page.kind === 'page' ? (
        <>
          <GroupTitle>Esta página</GroupTitle>
          <Row icon={FileText} label="Texto da página" sub={page.title} onClick={() => go({ k: 'page', id: page.id }, { scroll: true })} active={sel(`page-${page.id}`)} onHover={on => hover(on ? `page-${page.id}` : null)} />
        </>
      ) : (
        <>
          {(() => {
            const t = PAGE_PART[page.kind];
            const areas = AREA_KEYS.filter(k => AREAS[k].template === t);
            const above = areas.filter(k => k.endsWith('.top')), below = areas.filter(k => !k.endsWith('.top'));
            return (
              <>
                {above.map(k => <PartsList key={k} c={c} list={k} title={AREAS[k].name} help={AREAS[k].help} />)}
                {/* the product page is made of parts: each one has its own options */}
                {t !== 'product' && <>
                  <GroupTitle>Esta página</GroupTitle>
                  <Row icon={TEMPLATE_ICON[t]} label={TEMPLATES[t].name} sub="Textos, botões e o que aparece" onClick={() => go({ k: 'template', t }, { scroll: true })} active={sel(t)} onHover={on => hover(on ? t : null)} />
                </>}
                {below.map(k => <PartsList key={k} c={c} list={k} title={AREAS[k].name} help={AREAS[k].help} />)}
              </>
            );
          })()}
          {PAGE_HINT[page.kind] && <p className="mx-3 mt-3 rounded-xl bg-gray-50 px-3 py-2.5 text-[13px] leading-snug text-gray-600">{PAGE_HINT[page.kind]}</p>}
        </>
      )}

      {!bare && <>
      <GroupTitle>Rodapé</GroupTitle>
      <Row icon={PanelBottom} label="Rodapé" sub="Links, contato e redes sociais" onClick={() => go({ k: 'footer' }, { scroll: true })} active={sel('footer')} onHover={on => hover(on ? 'footer' : null)} />
      <Row icon={MessageCircle} label="Botão do WhatsApp" sub="Só aparece se o assistente estiver desligado" hidden={!g.whatsappButton}
        onEye={() => update(d => ({ ...d, global: { ...d.global, whatsappButton: !d.global.whatsappButton } }))} onClick={() => go({ k: 'whatsapp' })} />
      </>}

      <GroupTitle>Visual da loja inteira</GroupTitle>
      <Row icon={Palette} label="Cores, letras e logo" sub="Vale para todas as páginas" onClick={() => go({ k: 'theme' })} />
    </div>
  );
}

const PAGE_HINT: Partial<Record<PageSel['kind'], React.ReactNode>> = {
  product: <>Fotos, preços e descrições são editados em <b>Produtos</b>, no painel.</>,
  collection: <>O banner de cada coleção é colocado em <b>Produtos → Coleções</b>.</>,
  cart: <>Barra de prêmios, promoções, sugestões e cupom ficam em <b>Ofertas</b>, no painel.</>,
  checkout: <>A oferta que aparece antes de pagar fica em <b>Ofertas</b>. Formas de pagamento e frete ficam em <b>Configurações</b>.</>,
  thanks: <>Este é um pedido de mentira, só para você ver a página. O cupom de presente fica em <b>Ofertas</b>.</>,
  tracking: <>Este rastreio é um exemplo. Os envios de verdade ficam em <b>Pedidos → Rastreios</b>.</>,
};

/** One list of parts: the home page or an area of another page. */
function PartsList({ c, list, title, help, empty, tour }: { c: PanelCtx; list: ListKey; title: string; help?: string; empty?: string; tour?: boolean }) {
  const items = listOf(c.doc, list);
  return (
    <>
      <GroupTitle>{title}</GroupTitle>
      {help && <p className="-mt-1 mb-1.5 px-3 text-[12px] text-gray-500">{help}</p>}
      {items.length === 0 && empty && <p className="mx-2 rounded-2xl border-2 border-dashed border-gray-200 px-4 py-6 text-center text-[14px] text-gray-500">{empty}</p>}
      <div data-tour={tour ? 'tree' : undefined}>
        <Reorder.Group axis="y" values={items} onReorder={(l: Section[]) => c.update(d => withList(d, list, l), 'reorder')} className="space-y-1">
          {items.map((s, i) => <SectionRow key={s.id} s={s} i={i} c={c} list={list} />)}
        </Reorder.Group>
      </div>
      <button data-tour={tour ? 'add' : undefined} onClick={() => c.onAdd(list)}
        className={cx('mt-2 flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#dcaeb5] bg-[#dcaeb5]/10 font-bold text-[#5a1f2d] transition hover:border-[#7a2e3f] hover:bg-[#dcaeb5]/20 active:scale-[.99]', tour ? 'h-14 text-[15px]' : 'h-12 text-[14px]')}>
        <Plus className="h-5 w-5" /> Adicionar parte
      </button>
    </>
  );
}

/** Name of a part in the list: the Instagram part shows which profile it points to ("Instagram · @loja"). */
function rowLabel(s: Section): string {
  if (s.type === 'instagram') {
    const user = instagramUser(String(s.settings.url ?? '').trim()).replace(/^@/, '');
    if (user) return `${SECTIONS.instagram.name} · @${user}`;
  }
  return sectionTitle(s);
}

/** The eye: fixed parts of the product page keep their on/off among the page options. */
function toggleSection(d: ThemeDoc, s: Section): ThemeDoc {
  if (!isFixed(s.type)) return mapSection(d, s.id, x => ({ ...x, visible: !x.visible }));
  const k = FIXED[s.type].show;
  return k ? { ...d, templates: { ...d.templates, product: { ...d.templates.product, [k]: !fixedShown(d, s.type) } } } : d;
}

const FIXED_HINT: Partial<Record<SectionType, string>> = {
  'p-photos': 'As fotos são trocadas em Produtos, no painel. Aqui você só muda o lugar delas no celular.',
  'p-title': 'O nome é trocado em Produtos, no painel.', 'p-price': 'O preço é trocado em Produtos, no painel.',
  'p-rating': 'Aparece sozinha quando o produto tem avaliação aprovada.', 'p-kit': 'Cada promoção se arruma em Ofertas, no painel.',
};
function FixedPanel({ c, s }: { c: PanelCtx; s: Section }) {
  if (!isFixed(s.type)) return null;
  const fields = fixedFields(s.type);
  const set = (key: string, v: unknown) => c.update(d => ({ ...d, templates: { ...d.templates, product: { ...d.templates.product, [key]: v } } }), `t.product.${key}`);
  return (
    <div className="pb-28">
      <PanelHeader title={FIXED[s.type].name} sub="Vale para todos os produtos" icon={SECTION_ICON[s.type]} onBack={() => c.go({ k: 'root' })} />
      <div className="space-y-6 p-4">
        {FIXED_HINT[s.type] && <p className="rounded-xl bg-gray-50 px-3 py-2.5 text-[13px] text-gray-600">{FIXED_HINT[s.type]}</p>}
        {fields.length > 0 && <FieldList fields={fields} values={c.doc.templates.product} onChange={set} />}
      </div>
    </div>
  );
}

function SectionRow({ s, i, c, list }: { s: Section; i: number; c: PanelCtx; list: ListKey }) {
  const controls = useDragControls();
  const def = SECTIONS[s.type];
  const label = rowLabel(s);
  const move = (dir: number) => c.update(d => {
    const l = [...listOf(d, list)];
    const j = i + dir;
    if (j < 0 || j >= l.length) return d;
    [l[i], l[j]] = [l[j], l[i]];
    return withList(d, list, l);
  });
  const fixed = isFixed(s.type) ? FIXED[s.type] : null;
  const shown = isFixed(s.type) ? fixedShown(c.doc, s.type) : s.visible;
  const toggle = () => c.update(d => toggleSection(d, s));
  const last = i === listOf(c.doc, list).length - 1;
  // parts that fit in both places of the product page
  const other = fixed?.zones.find(z => z !== list);
  const arrow = 'grid h-7 w-6 place-items-center rounded-lg text-gray-400 hover:bg-white hover:text-gray-900 hover:shadow-sm disabled:opacity-25';
  return (
    <Reorder.Item value={s} dragListener={false} dragControls={controls} className="list-none" layout="position"
      whileDrag={{ scale: 1.03, boxShadow: '0 16px 40px rgba(0,0,0,.16)', backgroundColor: '#fff', borderRadius: 16, zIndex: 5 }}>
      <Row icon={SECTION_ICON[s.type]} label={label} sub={fixed ? fixed.description : label === def.name || label !== sectionTitle(s) ? undefined : def.name} hidden={!shown}
        active={c.hovered === s.id} onHover={on => c.hover(on ? s.id : null)}
        onClick={() => c.go({ k: 'section', id: s.id }, { scroll: true })}
        onEye={fixed && !fixed.show ? undefined : toggle}
        handle={
          <button onPointerDown={e => controls.start(e)} aria-label="Arrastar para mudar a ordem" title="Arraste para mudar a ordem"
            className="grid h-14 w-7 shrink-0 cursor-grab touch-none place-items-center text-gray-300 hover:text-gray-600 active:cursor-grabbing"><GripVertical className="h-5 w-5" /></button>
        }
        menu={<>
          <span className="flex shrink-0 flex-col">
            <button type="button" className={arrow} onClick={() => move(-1)} disabled={i === 0} aria-label={`Subir ${label}`} title="Subir"><ChevronUp className="h-4 w-4" /></button>
            <button type="button" className={arrow} onClick={() => move(1)} disabled={last} aria-label={`Descer ${label}`} title="Descer"><ChevronDown className="h-4 w-4" /></button>
          </span>
          {fixed ? other && <MoreMenu items={[{ label: other === 'product.side' ? 'Pôr do lado da foto' : 'Pôr embaixo, na largura toda', icon: other === 'product.side' ? ArrowUp : ArrowDown, onClick: () => c.update(d => {
            const without = withList(d, list, listOf(d, list).filter(x => x.id !== s.id));
            return withList(without, other, other === 'product.side' ? [...listOf(d, other), s] : [s, ...listOf(d, other)]);
          }) }]} /> : <MoreMenu items={[
          { label: 'Subir', icon: ArrowUp, onClick: () => move(-1), disabled: i === 0 },
          { label: 'Descer', icon: ArrowDown, onClick: () => move(1), disabled: last },
          { label: 'Duplicar', icon: Copy, onClick: () => c.update(d => { const l = [...listOf(d, list)]; l.splice(i + 1, 0, { ...structuredClone(s), id: newId(), blocks: s.blocks.map(b => ({ ...structuredClone(b), id: newId() })) }); return withList(d, list, l); }) },
          { label: s.visible ? 'Esconder' : 'Mostrar', icon: s.visible ? EyeOff : Eye, onClick: toggle },
          { label: 'Apagar', icon: Trash2, danger: true, onClick: () => c.update(d => mapSection(d, s.id, () => null)) },
        ]} />}
        </>}
      />
    </Reorder.Item>
  );
}

/* ---------------- one home section ---------------- */

export function SectionPanel({ c, id }: { c: PanelCtx; id: string }) {
  const s = findSection(c.doc, id)?.section;
  if (!s) return <Gone c={c} />;
  if (isFixed(s.type)) return <FixedPanel c={c} s={s} />;
  const def = SECTIONS[s.type];
  const set = (key: string, v: unknown) => c.update(d => mapSection(d, id, x => ({ ...x, settings: { ...x.settings, [key]: v } })), `${id}.${key}`);
  const setBlocks = (blocks: Block[]) => c.update(d => mapSection(d, id, x => ({ ...x, blocks })), `${id}.blocks`);
  const addBlock = () => {
    const preset = def.preset().blocks[0] ?? {};
    const b: Block = { id: newId(), settings: { ...preset, ...(s.type === 'slideshow' ? { alt: `Banner ${s.blocks.length + 1}` } : {}), ...(s.type === 'collection-grid' ? { collectionId: null, image: null, label: '' } : {}) } };
    setBlocks([...s.blocks, b]);
    c.go({ k: 'block', id, blockId: b.id });
  };
  return (
    <div className="pb-28">
      <PanelHeader title={sectionTitle(s)} sub={def.name} icon={SECTION_ICON[s.type]} onBack={() => c.go({ k: 'root' })}
        actions={<button onClick={() => c.update(d => mapSection(d, id, x => ({ ...x, visible: !x.visible })))} className="grid h-10 w-10 place-items-center rounded-xl text-gray-500 hover:bg-gray-100" title={s.visible ? 'Esconder da loja' : 'Mostrar na loja'} aria-label={s.visible ? 'Esconder da loja' : 'Mostrar na loja'}>{s.visible ? <Eye className="h-5 w-5" /> : <EyeOff className="h-5 w-5" />}</button>} />
      <div className="space-y-6 p-4">
        {!s.visible && <p className="rounded-xl bg-amber-50 px-3 py-2.5 text-[13px] text-amber-800">Esta parte está escondida. Toque no olho lá em cima para mostrar.</p>}
        {def.fields.length > 0 && <FieldList fields={def.fields} values={s.settings} onChange={set} />}
        {def.block && (
          <div>
            <p className="mb-2 text-[14px] font-semibold text-gray-900">{s.type === 'slideshow' ? 'Banners' : s.type === 'services' ? 'Vantagens' : s.type === 'faq' ? 'Perguntas' : 'Itens'} <span className="font-normal text-gray-400">({s.blocks.length})</span></p>
            {s.blocks.length === 0 && <p className="mb-2 rounded-xl border-2 border-dashed border-gray-200 py-5 text-center text-[14px] text-gray-500">Nenhum item ainda.</p>}
            <Reorder.Group axis="y" values={s.blocks} onReorder={setBlocks} className="space-y-1.5">
              {s.blocks.map((b, i) => <BlockRow key={b.id} s={s} b={b} i={i} onOpen={() => c.go({ k: 'block', id, blockId: b.id })} />)}
            </Reorder.Group>
            {s.blocks.length < def.block.max && (
              <button onClick={addBlock} className="mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-gray-200 text-[14px] font-semibold text-[#66253a] hover:border-[#7a2e3f] hover:bg-[#dcaeb5]/10">
                <Plus className="h-4 w-4" /> {def.block.addLabel}
              </button>
            )}
            {s.blocks.length > 1 && <p className="mt-2 text-[12px] text-gray-500">Arraste pelos pontinhos para mudar a ordem.</p>}
          </div>
        )}
        <Btn variant="ghost" className="w-full text-red-600 hover:bg-red-50" onClick={() => { c.update(d => mapSection(d, id, () => null)); c.go({ k: 'root' }); }}>
          <Trash2 className="h-4 w-4" /> Apagar esta parte
        </Btn>
      </div>
    </div>
  );
}

function BlockRow({ s, b, i, onOpen }: { s: Section; b: Block; i: number; onOpen: () => void }) {
  const controls = useDragControls();
  const { collections } = useEditorData();
  // category tiles: show the collection's name and cover (like the store does) instead of "Categoria 1"
  const col = s.type === 'collection-grid' ? collections.find(x => x.id === b.settings.collectionId) : undefined;
  const own = (b.settings.image ?? b.settings.mobileImage) as ImageRef | null;
  const img = own ?? (col?.image ? { url: col.image, width: null, height: null } : null);
  const label = s.type === 'collection-grid' ? (String(b.settings.label ?? '').trim() || col?.title || 'Escolha a coleção') : blockTitle(s, b, i);
  return (
    <Reorder.Item value={b} dragListener={false} dragControls={controls} className="list-none" whileDrag={{ scale: 1.03, boxShadow: '0 12px 30px rgba(0,0,0,.15)' }}>
      <div className="flex items-center gap-1 rounded-xl border border-gray-200 bg-white p-1 shadow-sm">
        <button onPointerDown={e => controls.start(e)} className="grid h-12 w-7 shrink-0 cursor-grab touch-none place-items-center text-gray-300 hover:text-gray-500 active:cursor-grabbing" aria-label="Arrastar"><GripVertical className="h-4 w-4" /></button>
        <button onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-3 rounded-lg py-1 pr-2 text-left hover:bg-gray-50">
          {s.type === 'slideshow' || s.type === 'collection-grid' ? (
            <span className="relative h-11 w-16 shrink-0 overflow-hidden rounded-lg bg-gray-100 ring-1 ring-black/5">{img && <Image src={img.url} alt="" fill sizes="64px" className="object-cover" />}</span>
          ) : null}
          <span className="min-w-0 flex-1 truncate text-[14px] font-semibold text-gray-800">{label}</span>
          <ChevronRight className="h-4 w-4 shrink-0 text-gray-300" />
        </button>
      </div>
    </Reorder.Item>
  );
}

export function BlockPanel({ c, id, blockId }: { c: PanelCtx; id: string; blockId: string }) {
  const { collections } = useEditorData();
  const s = findSection(c.doc, id)?.section;
  const i = s?.blocks.findIndex(b => b.id === blockId) ?? -1;
  if (!s || i < 0 || !SECTIONS[s.type].block) return <Gone c={c} />;
  const b = s.blocks[i];
  const def = SECTIONS[s.type].block!;
  const set = (key: string, v: unknown) => c.update(d => mapSection(d, id, x => ({ ...x, blocks: x.blocks.map(y => (y.id === blockId ? { ...y, settings: { ...y.settings, [key]: v } } : y)) })), `${blockId}.${key}`);
  return (
    <div className="pb-28">
      <PanelHeader title={s.type === 'collection-grid' ? (String(b.settings.label ?? '').trim() || collections.find(x => x.id === b.settings.collectionId)?.title || 'Categoria') : blockTitle(s, b, i)} sub={sectionTitle(s)} onBack={() => c.go({ k: 'section', id })} />
      <div className="space-y-6 p-4">
        <FieldList fields={def.fields} values={b.settings} onChange={set} />
        <Btn variant="ghost" className="w-full text-red-600 hover:bg-red-50" onClick={() => { c.update(d => mapSection(d, id, x => ({ ...x, blocks: x.blocks.filter(y => y.id !== blockId) }))); c.go({ k: 'section', id }); }}>
          <Trash2 className="h-4 w-4" /> Remover este item
        </Btn>
      </div>
    </div>
  );
}

function Gone({ c }: { c: PanelCtx }) {
  useEffect(() => { c.go({ k: 'root' }); }, [c]);
  return null;
}

/* ---------------- global parts ---------------- */

type G = ThemeDoc['global'];
export function useGlobal(c: PanelCtx) {
  const g = c.doc.global;
  const set = <K extends keyof G>(k: K, v: G[K], key?: string) => c.update(d => ({ ...d, global: { ...d.global, [k]: v } }), key ?? `g.${String(k)}`);
  return { g, set };
}

export const swatchesOf = (g: G) => [
  { color: g.colors.primary, label: 'Cor principal' }, { color: g.colors.primaryDark, label: 'Cor escura' },
  { color: g.colors.background, label: 'Fundo' }, { color: g.colors.accentPink, label: 'Destaque' }, { color: g.announcement.bg, label: 'Barra de anúncio' },
];

export function HeaderPanel({ c }: { c: PanelCtx }) {
  const { g, set } = useGlobal(c);
  return (
    <div className="pb-28">
      <PanelHeader title="Cabeçalho e menu" sub="Aparece em todas as páginas" icon={PanelTop} onBack={() => c.go({ k: 'root' })} />
      <div className="space-y-6 p-4">
        <FieldShell label="Logo" help="Use uma imagem PNG com fundo transparente. Ela aparece sobre a cor principal.">
          <div className="rounded-2xl p-3" style={{ background: g.colors.primary }}>
            <ImagePicker value={{ url: g.logoUrl, width: null, height: null }} onChange={v => v && set('logoUrl', v.url)} ideal={{ w: 575, h: 230 }} folder="brand" removable={false} logo />
          </div>
        </FieldShell>
        <FieldShell label="Menu do topo" help="Toque num link para mudar o nome, o destino ou colocar links dentro dele. Categorias sem produtos somem sozinhas.">
          <MenuEditor value={g.header.menu} onChange={menu => set('header', { menu })} maxDepth={2} />
        </FieldShell>
      </div>
    </div>
  );
}

export function FooterPanel({ c }: { c: PanelCtx }) {
  const { g, set } = useGlobal(c);
  const f = g.footer;
  const put = (p: Partial<G['footer']>, key: string) => set('footer', { ...f, ...p }, `ft.${key}`);
  const soc = (k: keyof G['social'], v: string) => set('social', { ...g.social, [k]: v.trim() }, `soc.${k}`);
  return (
    <div className="pb-28">
      <PanelHeader title="Rodapé" sub="Fim de todas as páginas" icon={PanelBottom} onBack={() => c.go({ k: 'root' })} />
      <div className="space-y-6 p-4">
        <FieldShell label="Título da coluna de links"><TextInput value={f.menuTitle} onChange={v => put({ menuTitle: v }, 'menuTitle')} maxLength={60} /></FieldShell>
        <FieldShell label="Links do rodapé"><MenuEditor value={f.menu} onChange={menu => put({ menu }, 'menu')} maxDepth={0} /></FieldShell>
        <Toggle checked={f.showContact} onChange={v => put({ showContact: v }, 'showContact')} label="Coluna de contato" help="WhatsApp, e-mail e endereço (vêm de Configurações)." />
        {f.showContact && <FieldShell label="Título da coluna de contato"><TextInput value={f.contactTitle} onChange={v => put({ contactTitle: v }, 'contactTitle')} maxLength={60} /></FieldShell>}
        <FieldShell label="Título das redes sociais"><TextInput value={f.socialTitle} onChange={v => put({ socialTitle: v }, 'socialTitle')} maxLength={60} /></FieldShell>
        <div className="space-y-3 rounded-2xl bg-gray-50 p-3">
          <p className="text-[14px] font-semibold text-gray-900">Redes sociais</p>
          <p className="-mt-2 text-[13px] text-gray-500">Cole o link do perfil. Vazio = não aparece.</p>
          {([['instagram', 'Instagram'], ['facebook', 'Facebook'], ['tiktok', 'TikTok'], ['youtube', 'YouTube']] as const).map(([k, l]) => (
            <FieldShell key={k} label={l}><TextInput value={g.social[k]} onChange={v => soc(k, v)} placeholder={`https://${k}.com/…`} maxLength={300} /></FieldShell>
          ))}
        </div>
        <FieldShell label="Frase curta" help="Opcional. Aparece embaixo das redes sociais."><TextArea value={f.text} onChange={v => put({ text: v }, 'text')} maxLength={400} /></FieldShell>
        <Toggle checked={f.showPayments} onChange={v => put({ showPayments: v }, 'showPayments')} label="Bandeiras de pagamento" help="Visa, Mastercard, Pix… (conforme Configurações)." />
        <FieldShell label="Texto da faixa final" help="Ex.: razão social, CNPJ e direitos reservados."><TextArea value={f.legalText} onChange={v => put({ legalText: v }, 'legalText')} maxLength={300} rows={2} /></FieldShell>
      </div>
    </div>
  );
}

export function WhatsAppPanel({ c }: { c: PanelCtx }) {
  const { g, set } = useGlobal(c);
  return (
    <div className="pb-28">
      <PanelHeader title="Botão do WhatsApp" icon={MessageCircle} onBack={() => c.go({ k: 'root' })} />
      <div className="space-y-4 p-4">
        <Toggle checked={g.whatsappButton} onChange={v => set('whatsappButton', v)} label="Mostrar o botão" help="Bolinha verde no canto da tela que abre uma conversa com a loja. Com o assistente de perguntas ligado (Ofertas → Assistente), ele fica no lugar deste botão." />
        <p className="rounded-xl bg-gray-50 px-3 py-2.5 text-[13px] text-gray-600">O número do WhatsApp fica em <b>Configurações → Loja</b>.</p>
      </div>
    </div>
  );
}

export function ThemePanel({ c }: { c: PanelCtx }) {
  const { g, set } = useGlobal(c);
  const col = (k: keyof G['colors'], v: string) => set('colors', { ...g.colors, [k]: v }, `col.${k}`);
  const colors: { k: keyof G['colors']; label: string; help: string }[] = [
    { k: 'primary', label: 'Cor principal', help: 'Cabeçalho, títulos e botões.' },
    { k: 'primaryDark', label: 'Cor escura', help: 'Detalhes, textos de destaque e a faixa do rodapé.' },
    { k: 'background', label: 'Cor do fundo', help: 'Fundo de todas as páginas.' },
    { k: 'accentPink', label: 'Cor de alerta', help: 'Bolinha com o número de itens do carrinho.' },
  ];
  return (
    <div className="pb-28">
      <link rel="stylesheet" href={`https://fonts.googleapis.com/css2?${FONTS.filter(f => f !== 'Montserrat').map(f => 'family=' + encodeURIComponent(f).replace(/%20/g, '+') + ':wght@600').join('&')}&display=swap`} />
      <PanelHeader title="Cores, letras e logo" sub="Vale para a loja inteira" icon={Palette} onBack={() => c.go({ k: 'root' })} />
      <div className="space-y-6 p-4">
        <div className="space-y-5">
          {colors.map(x => <FieldShell key={x.k} label={x.label} help={x.help}><ColorPicker value={g.colors[x.k]} onChange={v => v && col(x.k, v)} swatches={swatchesOf(g)} /></FieldShell>)}
        </div>
        <FieldShell label="Tipo de letra" help="Muda as letras de todas as páginas da loja.">
          <div className="grid grid-cols-2 gap-2">
            {FONTS.map(f => (
              <button key={f} type="button" onClick={() => set('font', f)}
                className={cx('rounded-xl border-2 px-3 py-3 text-left transition', g.font === f ? 'border-[#7a2e3f] bg-[#dcaeb5]/15' : 'border-gray-200 bg-white hover:border-gray-300')}>
                <span className="block text-[22px] leading-none text-gray-900" style={{ fontFamily: f === 'Montserrat' ? 'var(--font-montserrat)' : `'${f}'` }}>Aa</span>
                <span className="mt-1 block text-[12px] font-semibold text-gray-600">{f}</span>
              </button>
            ))}
          </div>
        </FieldShell>
        <FieldShell label="Logo" help="PNG com fundo transparente.">
          <div className="rounded-2xl p-3" style={{ background: g.colors.primary }}>
            <ImagePicker value={{ url: g.logoUrl, width: null, height: null }} onChange={v => v && set('logoUrl', v.url)} ideal={{ w: 575, h: 230 }} folder="brand" removable={false} logo />
          </div>
        </FieldShell>
        <FieldShell label="Ícone da aba do navegador" help="Imagem quadrada pequena (ex.: 64 × 64 px). Aparece na aba do navegador.">
          <div className="flex items-center gap-3">
            <span className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-gray-100 ring-1 ring-black/5">{g.faviconUrl && <Image src={g.faviconUrl} alt="" fill sizes="56px" className="object-contain p-2" />}</span>
            <div className="flex-1"><ImagePicker value={null} onChange={v => v && set('faviconUrl', v.url)} ideal={{ w: 64, h: 64 }} folder="brand" /></div>
          </div>
        </FieldShell>
      </div>
    </div>
  );
}

/* ---------------- page templates ---------------- */

export function TemplatePanel({ c, t }: { c: PanelCtx; t: TemplateKey }) {
  const def = TEMPLATES[t];
  const values = c.doc.templates[t];
  const set = (key: string, v: unknown) => c.update(d => ({ ...d, templates: { ...d.templates, [t]: { ...d.templates[t], [key]: v } } }), `t.${t}.${key}`);
  return (
    <div className="pb-28">
      <PanelHeader title={def.name} sub={def.description} icon={TEMPLATE_ICON[t]} onBack={() => c.go({ k: 'root' })} />
      <div className="p-4"><FieldList fields={def.fields} values={values} onChange={set} /></div>
    </div>
  );
}

/* ---------------- institutional page text ---------------- */

export function PagePanel({ c, id }: { c: PanelCtx; id: number }) {
  const edit = c.doc.pages[String(id)];
  const [orig, setOrig] = useState<{ title: string; bodyHtml: string; handle: string } | null>(null);
  // reloaded when the pending edit goes away (published/discarded) and when coming back to this tab: the page may have
  // been saved in "Loja online → Páginas" meanwhile, and the editor must not start a new edit from an old text
  const hasEdit = !!edit;
  useEffect(() => {
    let live = true;
    const load = () => pageContentAction(id).then(r => { if (live && r.ok && r.data) setOrig(r.data); });
    load();
    const onVisible = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { live = false; document.removeEventListener('visibilitychange', onVisible); };
  }, [id, hasEdit]);
  const cur = edit ?? (orig ? { title: orig.title, bodyHtml: orig.bodyHtml } : null);
  const set = (p: Partial<{ title: string; bodyHtml: string }>) => cur && c.update(d => ({ ...d, pages: { ...d.pages, [String(id)]: { ...cur, ...p } } }), `page.${id}.${Object.keys(p)[0]}`);
  return (
    <div className="pb-28">
      <PanelHeader title="Texto da página" sub={orig ? `Endereço: /${orig.handle}/` : undefined} icon={FileText} onBack={() => c.go({ k: 'root' })} />
      {!cur ? <div className="grid place-items-center py-16"><span className="h-8 w-8 animate-spin rounded-full border-[3px] border-[#7a2e3f]/25 border-t-[#7a2e3f]" /></div> : (
        <div className="space-y-6 p-4">
          <FieldShell label="Título"><TextInput value={cur.title} onChange={v => set({ title: v })} maxLength={150} /></FieldShell>
          <FieldShell label="Texto" help="Use os botões para deixar em negrito, itálico ou colocar links."><RichText value={cur.bodyHtml} onChange={v => set({ bodyHtml: v })} /></FieldShell>
          <p className="rounded-xl bg-gray-50 px-3 py-2.5 text-[13px] text-gray-600">Para criar páginas novas ou mudar o endereço, use <b>Loja online → Páginas</b>.</p>
        </div>
      )}
    </div>
  );
}

