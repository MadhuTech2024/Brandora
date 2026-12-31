export function PageHeader({
  eyebrow,
  eyebrowTone = 'action',
  title,
  description,
  actions,
  className = '',
}) {
  const eyebrowColor =
    eyebrowTone === 'accent'
      ? 'text-[var(--color-accent)]'
      : 'text-[var(--color-action)]'

  return (
    <header
      className={`flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between ${className}`}
    >
      <div className="min-w-0">
        {eyebrow && (
          <p className={`text-xs font-bold uppercase tracking-[0.14em] ${eyebrowColor}`}>
            {eyebrow}
          </p>
        )}
        <h2 className="mt-1.5 text-2xl font-extrabold tracking-tight text-[var(--color-ink)] sm:text-3xl">
          {title}
        </h2>
        {description && (
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--color-muted)]">
            {description}
          </p>
        )}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-3">{actions}</div>}
    </header>
  )
}
