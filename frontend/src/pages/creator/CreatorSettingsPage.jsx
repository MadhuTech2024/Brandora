import { LogOut } from 'lucide-react'
import { useNavigate } from 'react-router-dom'

import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { useAuth } from '../../hooks/useAuth'

export function CreatorSettingsPage() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  const handleLogout = async () => {
    await logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="mx-auto max-w-4xl">
      <div>
        <p className="text-sm font-semibold text-[var(--color-accent)]">Account settings</p>
        <h2 className="mt-2 text-3xl font-bold text-[var(--color-ink)]">Settings</h2>
      </div>
      <Card className="mt-7 p-5 sm:p-6">
        <h3 className="font-bold text-[var(--color-ink)]">Account information</h3>
        <dl className="mt-5 grid gap-4 sm:grid-cols-2">
          <div><dt className="text-xs text-[var(--color-muted)]">Name</dt><dd className="mt-1 text-sm font-semibold">{user?.full_name || 'Not provided'}</dd></div>
          <div><dt className="text-xs text-[var(--color-muted)]">Email</dt><dd className="mt-1 text-sm font-semibold">{user?.email}</dd></div>
          <div><dt className="text-xs text-[var(--color-muted)]">Role</dt><dd className="mt-1 text-sm font-semibold">{user?.role}</dd></div>
          <div><dt className="text-xs text-[var(--color-muted)]">Display name</dt><dd className="mt-1 text-sm font-semibold">{user?.creator_display_name || 'Not provided'}</dd></div>
        </dl>
      </Card>
      <Card className="mt-5 p-5 sm:p-6">
        <h3 className="font-bold text-[var(--color-ink)]">Session</h3>
        <p className="mt-2 text-sm text-[var(--color-muted)]">Sign out from this browser and revoke your refresh session.</p>
        <Button variant="secondary" className="mt-5" onClick={handleLogout}>
          <LogOut size={17} /> Sign out
        </Button>
      </Card>
    </div>
  )
}
