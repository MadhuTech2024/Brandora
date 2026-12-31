import { AlertCircle, LoaderCircle } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'

import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { AuthLayout } from '../../layouts/AuthLayout'
import { authService } from '../../services/authService'

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')
    setIsSubmitting(true)
    try {
      await authService.requestPasswordReset(email)
      setSubmitted(true)
    } catch {
      setError('We could not submit your request. Please try again shortly.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <AuthLayout
      title="Reset your password"
      description="Enter the email address associated with your account."
    >
      {submitted ? (
        <div role="status" className="space-y-5">
          <p className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-white p-4 text-sm leading-6 text-[var(--color-ink)]">
            If an account exists for this email, password reset instructions will be sent.
          </p>
          <Button as={Link} to="/login" variant="secondary" className="w-full">
            Return to sign in
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate>
          {error && (
            <div role="alert" className="mb-5 flex gap-3 text-sm text-[var(--color-danger)]">
              <AlertCircle size={18} className="mt-0.5 shrink-0" />
              {error}
            </div>
          )}
          <Input
            id="password-reset-email"
            label="Email address"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@company.com"
          />
          <Button type="submit" className="mt-6 w-full" disabled={isSubmitting || !email.trim()}>
            {isSubmitting && <LoaderCircle size={17} className="animate-spin" />}
            {isSubmitting ? 'Sending…' : 'Send reset instructions'}
          </Button>
        </form>
      )}
    </AuthLayout>
  )
}
