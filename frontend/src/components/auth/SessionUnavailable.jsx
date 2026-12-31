import { AlertCircle, LoaderCircle } from 'lucide-react'

import { Button } from '../ui/Button'

export function SessionUnavailable({ message, onRetry, isRetrying = false }) {
  return (
    <main className="grid min-h-[60vh] place-items-center px-5 py-12">
      <section
        role="alert"
        className="w-full max-w-lg rounded-[var(--radius-lg)] border border-[var(--color-danger-soft)] bg-white p-6 shadow-[var(--shadow-card)]"
      >
        <AlertCircle size={22} className="text-[var(--color-danger)]" />
        <h1 className="mt-4 text-xl font-bold text-[var(--color-ink)]">
          Your session could not be checked
        </h1>
        <p className="mt-2 text-sm leading-6 text-[var(--color-muted)]">{message}</p>
        <Button className="mt-5" onClick={onRetry} disabled={isRetrying}>
          {isRetrying && <LoaderCircle size={16} className="animate-spin" />}
          {isRetrying ? 'Retrying…' : 'Try again'}
        </Button>
      </section>
    </main>
  )
}
