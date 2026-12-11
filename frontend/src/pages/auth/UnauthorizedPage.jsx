import { ShieldAlert } from 'lucide-react'
import { Link } from 'react-router-dom'

import { Button } from '../../components/ui/Button'
import { Container } from '../../components/ui/Container'

export function UnauthorizedPage() {
  return (
    <main className="grid min-h-screen place-items-center bg-[var(--color-surface-subtle)] px-5">
      <Container>
        <div className="mx-auto max-w-md text-center">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-[var(--radius-md)] bg-[var(--color-danger-soft)] text-[var(--color-danger)]">
            <ShieldAlert size={22} />
          </span>
          <h1 className="mt-5 text-3xl font-bold text-[var(--color-ink)]">Access unavailable</h1>
          <p className="mt-3 text-sm leading-6 text-[var(--color-muted)]">
            This area is not available for your account role.
          </p>
          <Button as={Link} to="/" variant="secondary" className="mt-6">
            Return to AdConnect
          </Button>
        </div>
      </Container>
    </main>
  )
}
