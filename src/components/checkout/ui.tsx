'use client';
import { useId, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Check, Copy, LoaderCircle } from 'lucide-react';

export function cx(...c: (string | false | null | undefined)[]) { return c.filter(Boolean).join(' '); }

type FieldProps = React.ComponentProps<'input'> & { label: string; error?: string | null; hint?: string; right?: React.ReactNode };
export function Field({ label, error, hint, right, className, ...props }: FieldProps) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-[13px] font-semibold text-ink/80">{label}</label>
      <div className="relative">
        <input
          id={id}
          {...props}
          aria-invalid={!!error || undefined}
          aria-describedby={error ? `${id}-err` : undefined}
          className={cx(
            'h-12 w-full rounded-xl border bg-white px-3.5 text-[15px] text-ink outline-none transition placeholder:text-black/30',
            'focus:border-primary-dark focus:ring-4 focus:ring-primary/30 disabled:bg-black/[.03]',
            error ? 'border-red-400' : 'border-black/15',
            right ? 'pr-11' : '',
          )}
        />
        {right ? <div className="absolute inset-y-0 right-3 flex items-center">{right}</div> : null}
      </div>
      <AnimatePresence initial={false}>
        {error ? (
          <motion.p id={`${id}-err`} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="mt-1 text-xs font-medium text-red-600">
            {error}
          </motion.p>
        ) : hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
      </AnimatePresence>
    </div>
  );
}

export function SelectField({ label, error, children, className, ...props }: React.SelectHTMLAttributes<HTMLSelectElement> & { label: string; error?: string | null }) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-[13px] font-semibold text-ink/80">{label}</label>
      <select id={id} {...props} className={cx('h-12 w-full rounded-xl border bg-white px-3 text-[15px] outline-none focus:border-primary-dark focus:ring-4 focus:ring-primary/30', error ? 'border-red-400' : 'border-black/15')}>
        {children}
      </select>
      {error ? <p className="mt-1 text-xs font-medium text-red-600">{error}</p> : null}
    </div>
  );
}

export function PrimaryButton({ loading, children, className, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { loading?: boolean }) {
  return (
    <motion.button
      whileTap={{ scale: 0.98 }}
      {...(props as object)}
      disabled={props.disabled || loading}
      className={cx(
        'flex h-13 w-full items-center justify-center gap-2 rounded-full bg-[var(--pay-bg,var(--color-primary-dark))] px-6 text-sm font-bold uppercase tracking-[1.5px] text-white shadow-[0_8px_20px_-8px_rgba(122,46,63,.8)] transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60',
        className,
      )}
    >
      {loading ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : null}
      {children}
    </motion.button>
  );
}

export function CopyButton({ value, label = 'Copiar', className }: { value: string; label?: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try { await navigator.clipboard.writeText(value); } catch {
          const t = document.createElement('textarea'); t.value = value; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove();
        }
        setCopied(true); setTimeout(() => setCopied(false), 2500);
      }}
      className={cx('inline-flex items-center justify-center gap-2 rounded-full px-5 text-sm font-bold uppercase tracking-wider transition', copied ? 'bg-emerald-600 text-white' : 'bg-primary-dark text-white hover:brightness-105', className)}
    >
      {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
      {copied ? 'Copiado!' : label}
    </button>
  );
}

export function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return <section className={cx('rounded-card bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,.04)] md:p-7', className)}>{children}</section>;
}
