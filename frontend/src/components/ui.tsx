import React, { ReactNode, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, ChevronLeft, Eye, EyeOff, Info, Loader2, LucideIcon, Search, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

const cx = (...parts: Array<string | false | null | undefined>) => parts.filter(Boolean).join(' ');

// ── Button ────────────────────────────────────────────────────────────────

const VARIANTS = {
  primary: 'bg-primary-700 text-white hover:bg-primary-800',
  secondary: 'bg-slate-100 text-slate-800 hover:bg-slate-200',
  ghost: 'text-slate-700 hover:bg-slate-100',
  danger: 'bg-red-700 text-white hover:bg-red-800',
};

const PRESS = 'transition-[transform,background-color,color] duration-150 ease-out active:scale-[0.97] disabled:active:scale-100';

/** Classes for links and labels that must look like a button. */
export const buttonClass = (variant: keyof typeof VARIANTS = 'primary', className = '') =>
  cx('inline-flex items-center justify-center gap-2 min-h-11 px-4 rounded-control text-sm font-medium whitespace-nowrap select-none disabled:opacity-50 disabled:cursor-not-allowed', PRESS, VARIANTS[variant], className);

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof VARIANTS;
  icon?: LucideIcon;
  loading?: boolean;
}

export const Button: React.FC<ButtonProps> = ({ variant, icon: Icon, loading, disabled, className, children, type = 'button', ...rest }) => (
  <button type={type} disabled={disabled || loading} aria-busy={loading || undefined} className={buttonClass(variant, className)} {...rest}>
    {loading ? <Loader2 size={18} className="animate-spin" aria-hidden /> : Icon && <Icon size={18} className="shrink-0" aria-hidden />}
    {children}
  </button>
);

interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  icon: LucideIcon;
  label: string;
}

export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(({ icon: Icon, label, className, type = 'button', ...rest }, ref) => (
  <button
    ref={ref}
    type={type}
    aria-label={label}
    title={label}
    className={cx('w-11 h-11 shrink-0 inline-flex items-center justify-center rounded-control text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50', PRESS, className)}
    {...rest}
  >
    <Icon size={20} aria-hidden />
  </button>
));

// ── Dialog ────────────────────────────────────────────────────────────────

const WIDTHS = { sm: 'sm:max-w-sm', md: 'sm:max-w-md', lg: 'sm:max-w-2xl', xl: 'sm:max-w-5xl' };

interface DialogProps {
  title: ReactNode;
  description?: ReactNode;
  onClose: () => void;
  /** While true the dialog cannot be dismissed. */
  busy?: boolean;
  size?: keyof typeof WIDTHS;
  footer?: ReactNode;
  /** Removes the body padding, for maps and lists that run edge to edge. */
  flush?: boolean;
  children?: ReactNode;
}

/** Native modal dialog: the browser gives the focus trap, Escape and the inert background. */
export const Dialog: React.FC<DialogProps> = ({ title, description, onClose, busy, size = 'md', footer, flush, children }) => {
  const { t } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const pressedBackdrop = useRef(false);

  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    // On touch, focusing a field would throw the keyboard over the sheet before it is read.
    if (window.matchMedia('(pointer: fine)').matches) bodyRef.current?.querySelector<HTMLElement>('input:not([disabled]):not([type=checkbox]), select')?.focus();
    return () => dialog.close(); // gives focus back to the control that opened it
  }, []);

  const dismiss = () => { if (!busy) onClose(); };

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => { e.preventDefault(); dismiss(); }}
      // Only a press that starts and ends on the backdrop closes: selecting text must not.
      onPointerDown={(e) => { pressedBackdrop.current = e.target === e.currentTarget; }}
      onClick={(e) => { if (pressedBackdrop.current && e.target === e.currentTarget) dismiss(); }}
      className={cx('m-0 mt-auto sm:m-auto p-0 w-full max-w-full max-h-[92dvh] rounded-t-surface sm:rounded-surface bg-white text-slate-900 shadow-floating animate-sheet', WIDTHS[size])}
    >
      <div className="flex flex-col max-h-[92dvh]">
        <header className="flex items-start gap-3 ps-5 pe-3 pt-3 pb-3 shrink-0">
          <div className="flex-1 min-w-0 pt-2">
            <h2 id={titleId} className="text-lg font-semibold leading-snug">{title}</h2>
            {description && <p className="mt-1 text-sm text-slate-600 leading-relaxed">{description}</p>}
          </div>
          <IconButton icon={X} label={t('common.close')} onClick={dismiss} disabled={busy} />
        </header>
        <div ref={bodyRef} className={cx('min-h-0 overflow-y-auto overscroll-contain', !flush && 'px-5 pb-5 pt-1')}>{children}</div>
        {footer && <footer className="flex flex-wrap items-center justify-end gap-2 px-5 py-4 shrink-0 border-t border-slate-100">{footer}</footer>}
      </div>
    </dialog>
  );
};

interface ConfirmProps {
  title: ReactNode;
  message?: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export const ConfirmDialog: React.FC<ConfirmProps> = ({ title, message, confirmLabel, cancelLabel, danger, busy, onConfirm, onClose }) => {
  const { t } = useTranslation();
  return (
    <Dialog
      size="sm"
      title={title}
      description={message}
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>{cancelLabel ?? t('common.cancel')}</Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm} loading={busy}>{confirmLabel}</Button>
        </>
      }
    />
  );
};

// ── Form fields ───────────────────────────────────────────────────────────

const CONTROL = 'w-full min-h-11 px-3.5 rounded-control bg-white border border-slate-400 text-base sm:text-sm placeholder:text-slate-500 transition-colors duration-150 hover:border-slate-500 focus:border-primary-700 disabled:bg-slate-100 disabled:text-slate-600 disabled:border-slate-300';

interface FieldShellProps {
  label: ReactNode;
  hint?: ReactNode;
  action?: ReactNode;
  className?: string;
  children: (ids: { id: string; describedBy?: string }) => ReactNode;
}

export const FieldShell: React.FC<FieldShellProps> = ({ label, hint, action, className, children }) => {
  const id = useId();
  return (
    <div className={className}>
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <label htmlFor={id} className="text-sm font-medium text-slate-800">{label}</label>
        {action}
      </div>
      {children({ id, describedBy: hint ? `${id}-hint` : undefined })}
      {hint && <p id={`${id}-hint`} className="mt-1.5 text-xs text-slate-600 leading-relaxed">{hint}</p>}
    </div>
  );
};

interface FieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: ReactNode;
  hint?: ReactNode;
  action?: ReactNode;
}

export const Field: React.FC<FieldProps> = ({ label, hint, action, className, type = 'text', ...rest }) => {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  const isPassword = type === 'password';
  return (
    <FieldShell label={label} hint={hint} action={action} className={className}>
      {({ id, describedBy }) => (
        <div className="relative">
          <input
            id={id}
            aria-describedby={describedBy}
            type={isPassword && visible ? 'text' : type}
            className={cx(CONTROL, isPassword && 'pe-12', rest.dir === 'ltr' && 'rtl:text-right')}
            {...rest}
            // A password keeps the page direction so the toggle never covers the text.
            dir={isPassword ? undefined : rest.dir}
          />
          {isPassword && (
            <button
              type="button"
              onClick={() => setVisible(!visible)}
              aria-label={t(visible ? 'common.hidePassword' : 'common.showPassword')}
              className="absolute inset-y-0 end-0 w-11 inline-flex items-center justify-center rounded-control text-slate-600 hover:text-slate-900"
            >
              {visible ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
            </button>
          )}
        </div>
      )}
    </FieldShell>
  );
};

interface SelectFieldProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label: ReactNode;
  hint?: ReactNode;
}

export const SelectField: React.FC<SelectFieldProps> = ({ label, hint, className, children, ...rest }) => (
  <FieldShell label={label} hint={hint} className={className}>
    {({ id, describedBy }) => (
      <select id={id} aria-describedby={describedBy} className={CONTROL} {...rest}>{children}</select>
    )}
  </FieldShell>
);

/** Six-digit code. Outside production the server returns the code, so offer to fill it in. */
export const CodeField: React.FC<{ value: string; onChange: (v: string) => void; label: string; demoCode?: string }> = ({ value, onChange, label, demoCode }) => {
  const { t } = useTranslation();
  return (
    <div>
      <FieldShell label={label}>
        {({ id }) => (
          <input
            id={id}
            dir="ltr"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            required
            value={value}
            onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))}
            className={cx(CONTROL, 'min-h-14 sm:text-2xl text-2xl text-center tracking-[0.4em] tabular-nums')}
          />
        )}
      </FieldShell>
      {demoCode && (
        <div className="mt-3 flex items-center justify-between gap-3 text-sm text-slate-600">
          <span>{t('common.testCode')} <bdi className="font-semibold text-slate-900 tabular-nums">{demoCode}</bdi></span>
          <Button variant="secondary" onClick={() => onChange(demoCode)}>{t('common.fillCode')}</Button>
        </div>
      )}
    </div>
  );
};

export const SearchField: React.FC<{ value: string; onChange: (v: string) => void; label: string; className?: string }> = ({ value, onChange, label, className }) => {
  const { t } = useTranslation();
  return (
    <div className={cx('relative', className)} role="search">
      <Search size={18} aria-hidden className="absolute inset-y-0 my-auto start-3.5 text-slate-500 pointer-events-none" />
      <input type="text" aria-label={label} placeholder={label} value={value} onChange={(e) => onChange(e.target.value)} className={cx(CONTROL, 'ps-11 pe-11')} />
      {value && (
        <button type="button" onClick={() => onChange('')} aria-label={t('common.clear')} className="absolute inset-y-0 end-0 w-11 inline-flex items-center justify-center rounded-control text-slate-600 hover:text-slate-900">
          <X size={16} aria-hidden />
        </button>
      )}
    </div>
  );
};

export const Switch: React.FC<{ checked: boolean; onChange: () => void; label: string; busy?: boolean; text?: string }> = ({ checked, onChange, label, busy, text }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    disabled={busy}
    onClick={onChange}
    className="group inline-flex items-center gap-2.5 min-h-11 rounded-control text-sm text-slate-700 disabled:opacity-60"
  >
    <span className={cx('w-10 h-6 p-0.5 rounded-full transition-colors duration-200', checked ? 'bg-primary-700' : 'bg-slate-500')}>
      <span className={cx('block w-5 h-5 rounded-full bg-white shadow-raised transition-transform duration-300 ease-spring', checked && 'translate-x-4 rtl:-translate-x-4')} />
    </span>
    {text}
  </button>
);

/** A small set of exclusive choices. */
export const Segmented = <T extends string | number>({ value, onChange, options, label, className }: {
  value: T; onChange: (v: T) => void; options: Array<{ value: T; label: ReactNode }>; label: string; className?: string;
}) => (
  <div role="group" aria-label={label} className={cx('flex p-0.5 rounded-control bg-slate-200/70 overflow-x-auto', className)}>
    {options.map((o) => (
      <button
        key={o.value}
        type="button"
        aria-pressed={o.value === value}
        onClick={() => onChange(o.value)}
        className={cx('flex-[1_0_auto] min-h-11 min-w-11 px-3 rounded-[10px] text-sm whitespace-nowrap transition-[background-color,color,transform] duration-150 active:scale-[0.97]',
          o.value === value ? 'bg-white text-slate-900 font-medium shadow-raised' : 'text-slate-700 hover:text-slate-900')}
      >
        {o.label}
      </button>
    ))}
  </div>
);

// ── Feedback ──────────────────────────────────────────────────────────────

const TONES = {
  error: { box: 'bg-red-50 text-red-800', icon: AlertCircle },
  success: { box: 'bg-primary-50 text-primary-900', icon: CheckCircle2 },
  warning: { box: 'bg-amber-50 text-amber-900', icon: AlertCircle },
  info: { box: 'bg-slate-100 text-slate-800', icon: Info },
};

export const Alert: React.FC<{ tone?: keyof typeof TONES; className?: string; children: ReactNode }> = ({ tone = 'error', className, children }) => {
  const { box, icon: Icon } = TONES[tone];
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={cx('flex items-start gap-2.5 px-3.5 py-3 rounded-control text-sm leading-relaxed animate-pop', box, className)}>
      <Icon size={18} className="shrink-0 mt-0.5" aria-hidden />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
};

const DOTS = { good: 'bg-primary-600', warn: 'bg-amber-400', bad: 'bg-red-600', idle: 'bg-slate-400' };
export type Tone = keyof typeof DOTS;

/** Status is always a word plus a dot, never colour alone. */
export const Status: React.FC<{ tone: Tone; className?: string; children: ReactNode }> = ({ tone, className, children }) => (
  <span className={cx('inline-flex items-center gap-2 text-sm text-slate-700', className)}>
    <span className={cx('w-2 h-2 rounded-full shrink-0', DOTS[tone])} aria-hidden />
    {children}
  </span>
);

export const Toast: React.FC<{ tone?: 'success' | 'error'; onClose?: () => void; children: ReactNode }> = ({ tone = 'success', onClose, children }) => {
  const { t } = useTranslation();
  return (
    <div className="fixed inset-x-4 top-20 z-[1100] mx-auto max-w-sm">
      <div role={tone === 'error' ? 'alert' : 'status'} className="flex items-center gap-3 ps-4 pe-1 py-1 min-h-14 rounded-surface bg-slate-900 text-white text-sm shadow-floating animate-pop">
        <span className={cx('w-2 h-2 rounded-full shrink-0', tone === 'error' ? 'bg-red-400' : 'bg-primary-400')} aria-hidden />
        <div className="flex-1 min-w-0 py-2 leading-relaxed">{children}</div>
        {onClose && <IconButton icon={X} label={t('common.close')} onClick={onClose} className="!text-slate-300 hover:bg-slate-800 hover:!text-white" />}
      </div>
    </div>
  );
};

export const EmptyState: React.FC<{ icon: LucideIcon; title: ReactNode; hint?: ReactNode; children?: ReactNode }> = ({ icon: Icon, title, hint, children }) => (
  <div className="flex flex-col items-center justify-center text-center px-6 py-14">
    <Icon size={32} strokeWidth={1.5} className="text-slate-500" aria-hidden />
    <p className="mt-4 font-medium text-slate-900">{title}</p>
    {hint && <p className="mt-1 text-sm text-slate-600 max-w-sm">{hint}</p>}
    {children && <div className="mt-5">{children}</div>}
  </div>
);

export const Skeleton: React.FC<{ rows?: number; className?: string }> = ({ rows = 5, className }) => {
  const { t } = useTranslation();
  return (
    <div role="status" aria-label={t('common.loading')} className={cx('animate-pulse divide-y divide-slate-100', className)}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-4 px-5 h-16">
          <div className="h-3 rounded-full bg-slate-200" style={{ width: `${30 + ((i * 17) % 25)}%` }} />
          <div className="h-3 w-16 rounded-full bg-slate-100 ms-auto" />
        </div>
      ))}
    </div>
  );
};

// ── Page structure ────────────────────────────────────────────────────────

export const PageHeader: React.FC<{ title: ReactNode; subtitle?: ReactNode; children?: ReactNode }> = ({ title, subtitle, children }) => (
  <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4 mb-6">
    <div className="flex-1 basis-40 min-w-0">
      <h1 className="text-2xl font-semibold leading-snug">{title}</h1>
      {subtitle && <p className="mt-0.5 text-sm text-slate-600">{subtitle}</p>}
    </div>
    {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
  </div>
);

export const Surface: React.FC<React.HTMLAttributes<HTMLElement>> = ({ className, ...rest }) => (
  <section className={cx('bg-white rounded-surface shadow-raised', className)} {...rest} />
);

/** The page's headline numbers in one strip. With `to`, each one opens its list. */
export const StatStrip: React.FC<{ items: Array<{ label: string; value: number; to?: string }>; loading?: boolean }> = ({ items, loading }) => (
  <Surface className={cx('grid gap-px bg-slate-200 overflow-hidden', items.length === 3 ? 'grid-cols-3' : 'grid-cols-2 lg:grid-cols-4')}>
    {items.map(({ label, value, to }) => {
      const body = (
        <>
          <span className="block text-sm text-slate-600">{label}</span>
          <span className="block mt-1 text-2xl sm:text-3xl font-semibold tabular-nums">
            {loading ? <span className="block h-8 sm:h-9 w-12 rounded-control bg-slate-200 animate-pulse" /> : value.toLocaleString('en')}
          </span>
        </>
      );
      return to
        ? <Link key={label} to={to} className="bg-white p-4 sm:p-5 transition-colors duration-150 hover:bg-slate-50 focus-visible:-outline-offset-2">{body}</Link>
        : <div key={label} className="bg-white p-4 sm:p-5">{body}</div>;
    })}
  </Surface>
);

export interface Column<T> {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  /** The row's title on small screens; every other column becomes a labelled line. */
  main?: boolean;
  /** Rendered beside the title on small screens and at the end of the row on large ones. */
  actions?: boolean;
  className?: string;
}

/** One definition, two layouts: a real table from md up, stacked rows below. */
export const DataTable = <T,>({ rows, columns, rowKey, label, dimmed }: {
  rows: T[]; columns: Column<T>[]; rowKey: (row: T) => string; label: string; dimmed?: (row: T) => boolean;
}) => {
  const main = columns.find((c) => c.main) ?? columns[0];
  const actions = columns.find((c) => c.actions);
  const details = columns.filter((c) => c !== main && c !== actions);
  return (
    <>
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-sm" aria-label={label}>
          <thead>
            <tr className="text-slate-600 border-b border-slate-200">
              {columns.map((c) => (
                <th key={c.key} scope="col" className={cx('px-5 h-12 text-start font-medium whitespace-nowrap', c.className)}>
                  {c.actions ? <span className="sr-only">{c.header}</span> : c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row) => (
              <tr key={rowKey(row)} className={cx('transition-colors duration-150 hover:bg-slate-50', dimmed?.(row) && 'text-slate-600')}>
                {columns.map((c) => (
                  <td key={c.key} className={cx('px-5 h-16', c.main && 'font-medium', c.actions && 'text-end', c.className)}>
                    {c.actions ? <div className="flex items-center justify-end gap-1">{c.cell(row)}</div> : c.cell(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="md:hidden divide-y divide-slate-100" aria-label={label}>
        {rows.map((row) => (
          <li key={rowKey(row)} className={cx('ps-4 pe-2 py-3', dimmed?.(row) && 'text-slate-600')}>
            <div className="flex items-center justify-between gap-2 min-h-11">
              <div className="min-w-0 font-medium">{main.cell(row)}</div>
              {actions && <div className="flex items-center gap-1 shrink-0">{actions.cell(row)}</div>}
            </div>
            <dl className="mt-1 pe-2 space-y-1.5 text-sm">
              {details.map((c) => (
                <div key={c.key} className="flex items-center justify-between gap-4">
                  <dt className="text-slate-600">{c.header}</dt>
                  <dd className="min-w-0 text-end">{c.cell(row)}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
    </>
  );
};

export const Pagination: React.FC<{ page: number; pages: number; onChange: (page: number) => void }> = ({ page, pages, onChange }) => {
  const { t } = useTranslation();
  if (pages <= 1) return null;
  return (
    <nav aria-label={t('common.pagination')} className="flex items-center justify-between gap-4 px-4 py-2 border-t border-slate-100">
      <span className="text-sm text-slate-600 tabular-nums">{t('common.pageOf', { page, pages })}</span>
      <div className="flex">
        <IconButton icon={ChevronLeft} label={t('common.previous')} disabled={page <= 1} onClick={() => onChange(page - 1)} className="rtl:rotate-180" />
        <IconButton icon={ChevronLeft} label={t('common.next')} disabled={page >= pages} onClick={() => onChange(page + 1)} className="ltr:rotate-180" />
      </div>
    </nav>
  );
};

// ── Behaviour ─────────────────────────────────────────────────────────────

/** Closes a popover on an outside press or Escape, and returns focus to its button. */
export const usePopover = () => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onPress = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      ref.current?.querySelector('button')?.focus();
    };
    document.addEventListener('pointerdown', onPress);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPress);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);
  return { open, setOpen, ref };
};

/** Slides list items to their new place when the list reorders. Items need a data-key. */
export const useReorderMotion = <T extends HTMLElement>() => {
  const ref = useRef<T>(null);
  const tops = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const next = new Map<string, number>();
    for (const el of Array.from(ref.current?.children ?? []) as HTMLElement[]) {
      const key = el.dataset.key!;
      const before = tops.current.get(key);
      next.set(key, el.offsetTop);
      if (!still && before !== undefined && before !== el.offsetTop) {
        el.animate([{ transform: `translateY(${before - el.offsetTop}px)` }, { transform: 'none' }], { duration: 360, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1.05)' });
      }
    }
    tops.current = next;
  });
  return ref;
};
