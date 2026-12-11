import { CircleAlert } from 'lucide-react'
import { Link } from 'react-router-dom'

import { AuthLayout } from '../../layouts/AuthLayout'
import { Button } from '../../components/ui/Button'

export function ForgotPasswordPage() {
  return (
    <AuthLayout
      title="Password recovery"
      description="Password reset is not available until the backend provides a verified reset flow."
    >
      <div
        role="status"
        className="rounded-[var(--radius-lg)] border border-[var(--color-warning-soft)] bg-[var(--color-warning-soft)] p-4"
      >
        <div className="flex gap-3">
          <CircleAlert size={20} className="mt-0.5 shrink-0 text-[var(--color-warning)]" />
          <div>
            <p className="text-sm font-bold text-[var(--color-ink)]">
              Reset requests are not configured
            </p>
            <p className="mt-2 text-sm leading-6 text-[var(--color-muted)]">
              The current Django backend does not expose password reset request or confirmation
              endpoints. No reset email will be sent from this interface.
            </p>
          </div>
        </div>
      </div>
      <Button as={Link} to="/login" variant="secondary" className="mt-6 w-full">
        Return to sign in
      </Button>
    </AuthLayout>
  )
}
