const variants = {
  neutral: 'bg-[var(--color-brand-soft)] text-[var(--color-muted)]',
  action: 'bg-[var(--color-action-soft)] text-[var(--color-action-dark)]',
  accent: 'bg-[var(--color-accent-soft)] text-[#197668]',
  success: 'bg-[var(--color-success-soft)] text-[var(--color-success)]',
  warning: 'bg-[var(--color-warning-soft)] text-[var(--color-warning)]',
  danger: 'bg-[var(--color-danger-soft)] text-[var(--color-danger)]',
  info: 'bg-[var(--color-info-soft)] text-[var(--color-info)]',
}

export function Badge({ children, variant = 'neutral', className = '' }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${variants[variant]} ${className}`}
    >
      {children}
    </span>
  )
}
