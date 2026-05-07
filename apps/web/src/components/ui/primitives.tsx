import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  PropsWithChildren,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react';
import clsx from 'clsx';

export const Card = ({ children, className = '' }: PropsWithChildren<{ className?: string }>) => (
  <div className={clsx('rounded-2xl bg-white p-6 shadow-sm', className)}>{children}</div>
);

export const SectionTitle = ({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) => (
  <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
    <div>
      <h2 className="text-xl font-semibold text-slate-900">{title}</h2>
      {subtitle ? <p className="mt-1 text-sm text-slate-500">{subtitle}</p> : null}
    </div>
    {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
  </div>
);

export const Button = ({
  children,
  className = '',
  variant = 'primary',
  ...props
}: PropsWithChildren<ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'soft' }>) => (
  <button
    className={clsx(
      'rounded-xl px-4 py-3 text-sm font-medium disabled:opacity-60',
      variant === 'primary' && 'bg-slate-900 text-white',
      variant === 'secondary' && 'bg-slate-200 text-slate-700',
      variant === 'soft' && 'bg-slate-100 text-slate-700',
      className,
    )}
    {...props}
  >
    {children}
  </button>
);

export const Input = (props: InputHTMLAttributes<HTMLInputElement>) => (
  <input
    {...props}
    className={clsx(
      'w-full rounded-xl border border-slate-300 bg-white px-4 py-3 outline-none transition focus:border-slate-900',
      props.className,
    )}
  />
);

export const Select = (props: SelectHTMLAttributes<HTMLSelectElement>) => (
  <select
    {...props}
    className={clsx(
      'w-full rounded-xl border border-slate-300 bg-white px-4 py-3 outline-none transition focus:border-slate-900',
      props.className,
    )}
  />
);

export const TextArea = (props: TextareaHTMLAttributes<HTMLTextAreaElement>) => (
  <textarea
    {...props}
    className={clsx(
      'w-full rounded-xl border border-slate-300 bg-white px-4 py-3 outline-none transition focus:border-slate-900',
      props.className,
    )}
  />
);

export const Badge = ({ children, tone = 'blue' }: PropsWithChildren<{ tone?: 'blue' | 'emerald' | 'red' }>) => (
  <span
    className={clsx(
      'rounded-full px-3 py-1 text-xs font-medium',
      tone === 'blue' && 'bg-blue-50 text-blue-700',
      tone === 'emerald' && 'bg-emerald-50 text-emerald-700',
      tone === 'red' && 'bg-red-50 text-red-700',
    )}
  >
    {children}
  </span>
);

