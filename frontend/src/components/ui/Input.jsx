export function Input({
  label,
  id,
  error,
  hint,
  className = '',
  inputClassName = '',
  ...props
}) {
  const descriptionId = error ? `${id}-error` : hint ? `${id}-hint` : undefined

  return (
    <div className={className}>
      {label && (
        <label htmlFor={id} className="mb-2 block text-sm font-semibold text-[var(--color-ink)]">
          {label}
        </label>
      )}
      <input
        id={id}
        aria-invalid={Boolean(error)}
        aria-describedby={descriptionId}
        className={`h-11 w-full rounded-[var(--radius-md)] border bg-white px-3.5 text-sm text-[var(--color-ink)] placeholder:text-[var(--color-subtle)] focus:outline-none focus:ring-3 ${
          error
            ? 'border-[var(--color-danger)] focus:border-[var(--color-danger)] focus:ring-[rgba(180,35,24,0.12)]'
            : 'border-[var(--color-border)] focus:border-[var(--color-action)] focus:ring-[rgba(52,120,200,0.12)]'
        } ${inputClassName}`}
        {...props}
      />
      {error ? (
        <p id={`${id}-error`} className="mt-1.5 text-xs text-[var(--color-danger)]">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="mt-1.5 text-xs text-[var(--color-muted)]">
          {hint}
        </p>
      ) : null}
    </div>
  )
}
