import React, { useEffect, useRef } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { Check, X } from 'lucide-react';
import { cn, getInitials } from '../../lib/utils';

export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 rounded-xl font-label tracking-[-0.01em] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 active:scale-[0.985] disabled:opacity-45 disabled:cursor-not-allowed disabled:active:scale-100',
  {
    variants: {
      variant: {
        primary:
          'bg-gradient-to-r from-[#B91C1C] via-[#DC2626] to-[#E11D48] hover:from-[#991B1B] hover:via-[#B91C1C] hover:to-[#BE123C] text-white keep-white border border-red-400/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_4px_14px_rgba(220,38,38,0.22)] dark:from-[#EF4444] dark:via-[#DC2626] dark:to-[#E11D48] dark:hover:from-[#F87171] dark:hover:via-[#EF4444] dark:hover:to-[#F43F5E] dark:text-white dark:border-white/20 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_4px_16px_rgba(239,68,68,0.24)] font-semibold focus-visible:ring-[var(--accent)]',
        secondary:
          'bg-[var(--bg-card)] text-[var(--ink-primary)] border border-[var(--border-hairline)] shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:bg-[var(--bg-elevated)] hover:border-[var(--border-strong)] focus-visible:ring-[var(--accent)]',
        tertiary:
          'text-[var(--accent)] hover:bg-[var(--accent-soft)] focus-visible:ring-[var(--accent)]',
        danger:
          'bg-[#DC2626] text-white keep-white font-semibold border border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_2px_6px_rgba(220,38,38,0.25)] hover:bg-[#EF4444] focus-visible:ring-red-500',
        success:
          'bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/15 focus-visible:ring-emerald-500',
      },
      size: {
        sm: 'px-3.5 py-1.5 text-[12px] font-medium',
        md: 'px-4 py-2 text-[13px] font-medium',
        lg: 'px-5 py-2.5 text-[14px] font-semibold',
        icon: 'w-9 h-9 p-0',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export function Button({
  variant,
  size,
  className,
  type = 'button',
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    >
      {children}
    </button>
  );
}

export function Card({
  className,
  interactive = false,
  children,
}: {
  className?: string;
  interactive?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        'rounded-2xl bg-[var(--bg-card)] backdrop-blur-md border border-[var(--border-hairline)] shadow-[var(--shadow-card)]',
        interactive &&
          'transition-all duration-200 hover:border-[var(--border-strong)] hover:-translate-y-0.5',
        className
      )}
    >
      {children}
    </div>
  );
}

export function PageHero({
  eyebrow,
  title,
  description,
  icon,
  actions,
  children,
  className,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  icon?: React.ReactNode;
  actions?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        'relative overflow-hidden rounded-2xl bg-[var(--bg-card)] backdrop-blur-md border border-[var(--border-hairline)] shadow-[var(--shadow-card)]',
        className
      )}
    >
      <div
        aria-hidden="true"
        className="h-[2px] w-full bg-gradient-to-r from-[#FB7185] via-[#EF4444] to-[#991B1B]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-20 -right-12 w-64 h-48 rounded-full bg-gradient-to-br from-[#EF4444]/14 to-[#991B1B]/12 blur-3xl"
      />
      <div className="relative p-5 sm:p-6 flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1 flex flex-col gap-1.5">
            <span className="inline-flex items-center gap-1.5 w-fit font-mono text-[10.5px] uppercase tracking-widest text-[var(--accent)]">
              {icon}
              <span>{eyebrow}</span>
            </span>
            <h1 className="font-display text-[24px] sm:text-[28px] leading-tight tracking-[-0.02em] font-semibold text-[var(--ink-primary)]">
              {title}
            </h1>
            {description && (
              <p className="text-[13.5px] sm:text-[14px] text-[var(--ink-muted)] max-w-2xl leading-relaxed">
                {description}
              </p>
            )}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
        </div>
        {children}
      </div>
    </section>
  );
}

export function Badge({
  children,
  variant = 'default',
  className,
}: {
  children: React.ReactNode;
  variant?: 'default' | 'primary' | 'success' | 'error' | 'muted';
  className?: string;
}) {
  const styles = {
    default:
      'bg-[var(--bg-elevated)] text-[var(--ink-secondary)] border border-[var(--border-hairline)]',
    primary:
      'bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)]',
    success:
      'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/25',
    error: 'bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/25',
    muted:
      'bg-transparent text-[var(--ink-muted)] border border-[var(--border-hairline)]',
  }[variant];

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono text-[11px] font-medium',
        styles,
        className
      )}
    >
      {children}
    </span>
  );
}

export function FilterChip({
  label,
  selected,
  onClick,
  icon,
}: {
  label: string;
  selected?: boolean;
  onClick?: () => void;
  icon?: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        'inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border text-[12px] font-medium whitespace-nowrap transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] active:scale-[0.98]',
        selected
          ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)] font-semibold shadow-sm'
          : 'bg-[var(--bg-card)] border-[var(--border-hairline)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:border-[var(--border-strong)]'
      )}
    >
      {selected ? <Check className="w-3.5 h-3.5 text-[var(--accent)]" /> : icon}
      <span>{label}</span>
    </button>
  );
}

export function SegmentedTabs<T extends string>({
  tabs,
  value,
  onChange,
  ariaLabel = 'View selector',
}: {
  tabs: Array<{ id: T; label: string }>;
  value: T;
  onChange: (next: T) => void;
  ariaLabel?: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)]"
    >
      {tabs.map((tab) => {
        const active = value === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab.id)}
            className={cn(
              'px-3.5 py-1.5 rounded-lg text-[13px] font-medium transition-all duration-150',
              active
                ? 'bg-[var(--bg-card)] text-[var(--ink-primary)] shadow-sm border border-[var(--border-hairline)]'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)] border border-transparent'
            )}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

export function UserAvatar({
  src,
  name,
  size = 'md',
  className,
}: {
  src?: string | null;
  name: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}) {
  const sizeClass = {
    sm: 'w-8 h-8 text-[11px]',
    md: 'w-10 h-10 text-[13px]',
    lg: 'w-12 h-12 text-[14px]',
    xl: 'w-20 h-20 text-[22px]',
  }[size];

  if (src) {
    return (
      <img
        src={src}
        alt={name}
        className={cn(
          'rounded-full object-cover border border-[var(--border-strong)] shrink-0',
          sizeClass,
          className
        )}
      />
    );
  }

  return (
    <span
      aria-label={name}
      className={cn(
        'inline-flex items-center justify-center rounded-full bg-gradient-to-br from-[#EF4444]/15 via-[#DC2626]/15 to-[#991B1B]/25 text-[var(--accent)] border border-[var(--accent-border)] font-display font-semibold shrink-0',
        sizeClass,
        className
      )}
    >
      {getInitials(name)}
    </span>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      className="rounded-2xl bg-[var(--bg-card)] backdrop-blur-xl border border-[var(--border-strong)] text-[var(--ink-primary)] p-6 max-w-md w-[calc(100%-2rem)] shadow-[0_24px_60px_rgba(15,23,42,0.2)] dark:shadow-[0_32px_80px_rgba(0,0,0,0.75)] backdrop:bg-slate-950/60 backdrop:backdrop-blur-sm"
    >
      <header className="flex items-start justify-between gap-4 mb-5 pb-3.5 border-b border-[var(--border-hairline)]">
        <div className="flex flex-col gap-1">
          <h2 className="font-display text-[18px] font-semibold text-[var(--ink-primary)]">
            {title}
          </h2>
          {subtitle && (
            <p className="font-body text-[13px] text-[var(--ink-muted)]">{subtitle}</p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close dialog"
          className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-elevated)] transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </header>
      {children}
    </dialog>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <Card className="p-10 flex flex-col items-center text-center gap-3.5">
      <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#EF4444]/15 to-[#991B1B]/20 border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent)]">
        {icon}
      </div>
      <h3 className="font-display text-[18px] font-semibold text-[var(--ink-primary)]">
        {title}
      </h3>
      <p className="font-body text-[14px] text-[var(--ink-muted)] max-w-md">{description}</p>
      {action && <div className="mt-1">{action}</div>}
    </Card>
  );
}
