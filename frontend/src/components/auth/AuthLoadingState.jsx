import { LoaderCircle } from 'lucide-react'

export function AuthLoadingState() {
  return (
    <div className="grid min-h-screen place-items-center bg-[var(--color-surface-subtle)]">
      <div className="flex items-center gap-3 text-sm font-semibold text-[var(--color-muted)]">
        <LoaderCircle className="animate-spin" size={20} />
        Restoring your session…
      </div>
    </div>
  )
}
