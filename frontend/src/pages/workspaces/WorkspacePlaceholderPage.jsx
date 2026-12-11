import { LogOut } from 'lucide-react'
import { useNavigate } from 'react-router-dom'

import { Button } from '../../components/ui/Button'
import { useAuth } from '../../hooks/useAuth'

export function WorkspacePlaceholderPage({ role, title, description }) {
  const { logout, user } = useAuth()
  const navigate = useNavigate()

  const handleLogout = async () => {
    await logout()
    navigate('/login', { replace: true })
  }

  return (
    <main className="min-h-screen bg-[var(--color-surface-subtle)] px-5 py-10">
      <div className="mx-auto max-w-3xl rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-white p-8 shadow-[var(--shadow-card)]">
        <p className="text-sm font-semibold text-[var(--color-action)]">{role} workspace</p>
        <h1 className="mt-3 text-3xl font-bold text-[var(--color-ink)]">{title}</h1>
        <p className="mt-4 text-sm leading-6 text-[var(--color-muted)]">{description}</p>
        <div className="mt-6 rounded-[var(--radius-md)] bg-[var(--color-brand-soft)] p-4">
          <p className="text-sm font-semibold text-[var(--color-ink)]">
            Signed in as {user?.full_name || user?.email}
          </p>
          <p className="mt-1 text-xs text-[var(--color-muted)]">
            The full workspace is intentionally deferred to a later stage.
          </p>
        </div>
        <Button variant="secondary" className="mt-6" onClick={handleLogout}>
          <LogOut size={17} /> Sign out
        </Button>
      </div>
    </main>
  )
}
