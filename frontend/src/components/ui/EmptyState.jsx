export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="rounded-[var(--radius-lg)] border border-dashed border-[var(--color-border)] bg-white px-6 py-12 text-center">
      {Icon && (
        <span className="mx-auto grid h-11 w-11 place-items-center rounded-[var(--radius-md)] bg-[var(--color-brand-soft)] text-[var(--color-action)]">
          <Icon size={20} />
        </span>
      )}
      <h2 className="mt-4 text-lg font-bold text-[var(--color-ink)]">{title}</h2>
      {description && (
        <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[var(--color-muted)]">
          {description}
        </p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}
