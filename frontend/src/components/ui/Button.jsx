const variants = {
  primary:
    'bg-[var(--color-action)] text-white shadow-sm hover:bg-[var(--color-action-dark)] focus-visible:ring-[var(--color-action)]',
  secondary:
    'border border-[var(--color-border)] bg-white text-[var(--color-ink)] shadow-sm hover:border-[#C8CFD8] hover:bg-[var(--color-surface-subtle)] focus-visible:ring-[var(--color-action)]',
  ghost:
    'text-[var(--color-muted)] hover:bg-[var(--color-brand-soft)] hover:text-[var(--color-ink)] focus-visible:ring-[var(--color-action)]',
  light:
    'bg-white text-[var(--color-action-dark)] shadow-sm hover:bg-[var(--color-action-soft)] focus-visible:ring-white',
  accent:
    'bg-[var(--color-accent)] text-white shadow-sm hover:bg-[#1E8275] focus-visible:ring-[var(--color-accent)]',
}

const sizes = {
  sm: 'h-9 px-4 text-sm',
  md: 'h-11 px-5 text-sm',
  lg: 'h-12 px-6 text-base',
}

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  className = '',
  as: Component = 'button',
  type,
  ...props
}) {
  const buttonType = Component === 'button' ? type || 'button' : undefined

  return (
    <Component
      type={buttonType}
      className={`inline-flex min-w-0 items-center justify-center gap-2 rounded-[var(--radius-md)] font-semibold transition-[color,background-color,border-color,box-shadow,transform] duration-180 ease-out active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {children}
    </Component>
  )
}
