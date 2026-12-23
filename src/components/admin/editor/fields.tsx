'use client';
// Turns the field definitions of src/lib/theme/schema.ts into friendly controls.
import { useId } from 'react';
import { Check, CreditCard, MessageCircle, RotateCcw, ShieldCheck, Truck } from 'lucide-react';
import { SERVICE_ICONS, type Field, type ImageRef, type Settings } from '@/lib/theme/schema';
import { useEditorData } from './context';
import { CollectionPicker, ImagePicker, LinkPicker, ProductsPicker } from './pickers';
import { ColorPicker, FieldShell, RichText, Segmented, Slider, inputCls, TextArea, TextInput, Toggle, cx } from './ui';

const ICONS: Record<string, typeof Truck> = { 'shipping-circle': Truck, 'credit-card-circle': CreditCard, 'whatsapp-circle': MessageCircle, 'returns-circle': RotateCcw, 'security-circle': ShieldCheck };

export function FieldControl({ field: f, value, onChange }: { field: Field; value: unknown; onChange: (v: unknown) => void }) {
  const id = useId();
  const { swatches } = useEditorData();
  const s = typeof value === 'string' ? value : '';
  switch (f.kind) {
    case 'toggle':
      return <Toggle checked={value === true} onChange={onChange} label={f.label} help={f.help} />;
    case 'text':
      return <FieldShell label={f.label} help={f.help} htmlFor={id}><TextInput id={id} value={s} onChange={onChange} placeholder={f.placeholder} maxLength={f.maxLength} /></FieldShell>;
    case 'textarea':
      return <FieldShell label={f.label} help={f.help} htmlFor={id}><TextArea id={id} value={s} onChange={onChange} placeholder={f.placeholder} maxLength={f.maxLength} /></FieldShell>;
    case 'video':
      return <FieldShell label={f.label} help={f.help} htmlFor={id}><TextInput id={id} value={s} onChange={onChange} placeholder={f.placeholder} maxLength={300} /></FieldShell>;
    case 'richtext':
      return <FieldShell label={f.label} help={f.help}><RichText value={s} onChange={onChange} /></FieldShell>;
    case 'image':
      return <FieldShell label={f.label} help={f.help}><ImagePicker value={(value as ImageRef | null) ?? null} onChange={onChange} ideal={f.ideal} focal={f.focal} /></FieldShell>;
    case 'color':
      return <FieldShell label={f.label} help={f.help}><ColorPicker value={s} onChange={onChange} swatches={swatches} allowEmpty /></FieldShell>;
    case 'range':
      return <FieldShell label={f.label} help={f.help}><Slider value={typeof value === 'number' ? value : f.min ?? 0} onChange={onChange} min={f.min ?? 0} max={f.max ?? 100} step={f.step} unit={f.unit} /></FieldShell>;
    case 'segmented':
      return <FieldShell label={f.label} help={f.help}><Segmented value={s} onChange={onChange} options={f.options ?? []} /></FieldShell>;
    case 'link':
      return <FieldShell label={f.label} help={f.help}><LinkPicker value={s} onChange={onChange} /></FieldShell>;
    case 'collection':
      return <FieldShell label={f.label} help={f.help}><CollectionPicker value={typeof value === 'number' ? value : null} onChange={onChange} /></FieldShell>;
    case 'products':
      return <FieldShell label={f.label} help={f.help}><ProductsPicker value={Array.isArray(value) ? (value as number[]) : []} onChange={onChange} /></FieldShell>;
    case 'datetime':
      return <FieldShell label={f.label} help={f.help} htmlFor={id}><input id={id} type="datetime-local" value={s} onChange={e => onChange(e.target.value.slice(0, 16))} className={inputCls + ' h-12'} /></FieldShell>;
    case 'chips': {
      const on = Array.isArray(value) ? (value as string[]) : [];
      return (
        <FieldShell label={f.label} help={f.help}>
          <div className="flex flex-wrap gap-2">
            {(f.options ?? []).map(o => {
              const has = on.includes(o.value);
              return <button key={o.value} type="button" aria-pressed={has} onClick={() => onChange((f.options ?? []).map(x => x.value).filter(x => (x === o.value ? !has : on.includes(x))))}
                className={cx('inline-flex min-h-10 items-center gap-1.5 rounded-full border-2 px-3.5 text-[13px] font-semibold transition', has ? 'border-[#7a2e3f] bg-[#dcaeb5]/15 text-[#5a1f2d]' : 'border-gray-200 bg-white text-gray-500 hover:border-gray-300')}>{has && <Check className="h-3.5 w-3.5" />}{o.label}</button>;
            })}
          </div>
        </FieldShell>
      );
    }
    case 'icon':
      return (
        <FieldShell label={f.label} help={f.help}>
          <div className="grid grid-cols-5 gap-2">
            {SERVICE_ICONS.map(o => {
              const I = ICONS[o.value];
              const on = value === o.value;
              return (
                <button key={o.value} type="button" onClick={() => onChange(o.value)} title={o.label}
                  className={cx('flex flex-col items-center gap-1 rounded-xl border-2 py-2.5 text-[11px] font-semibold transition', on ? 'border-[#7a2e3f] bg-[#dcaeb5]/15 text-[#5a1f2d]' : 'border-gray-200 bg-white text-gray-500 hover:border-gray-300')}>
                  <I className="h-5 w-5" />{o.label}
                </button>
              );
            })}
          </div>
        </FieldShell>
      );
  }
}

/** A whole form for a list of fields (hides the ones whose `when` is false). */
export function FieldList({ fields, values, onChange }: { fields: Field[]; values: Settings; onChange: (key: string, v: unknown) => void }) {
  return (
    <div className="space-y-6">
      {fields.filter(f => !f.when || f.when(values)).map(f => (
        <FieldControl key={f.key} field={f} value={values[f.key]} onChange={v => onChange(f.key, v)} />
      ))}
    </div>
  );
}
