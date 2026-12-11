import { AlertCircle } from 'lucide-react'

export function ErrorPanel({ message, onRetry }) {
  return (
    <div
      role="alert"
      className="rounded-[var(--radius-lg)] border border-[var(--color-danger-soft)] bg-[var(--color-danger-soft)] p-5"
    >
      <div className="flex gap-3">
        <AlertCircle size={20} className="shrink-0 text-[var(--color-danger)]" />
        <div>
          <p className="text-sm font-semibold text-[var(--color-ink)]">
            This information could not be loaded
          </p>
          <p className="mt-1 text-sm text-[var(--color-muted)]">{message}</p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="mt-3 text-sm font-semibold text-[var(--color-action)]"
            >
              Try again
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
