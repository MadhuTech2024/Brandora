import { AlertCircle, LoaderCircle } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'

import { PasswordInput } from '../../components/auth/PasswordInput'
import { Button } from '../../components/ui/Button'
import { AuthLayout } from '../../layouts/AuthLayout'
import { authService } from '../../services/authService'

export function PasswordResetPage() {
  const { uid, token } = useParams()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (password !== confirmation) {
      setError('The passwords do not match.')
      return
    }

    setError('')
    setIsSubmitting(true)
    try {
      await authService.confirmPasswordReset({ uid, token, new_password: password })
      navigate('/login', {
        replace: true,
        state: { notice: 'Your password has been reset. Sign in with your new password.' },
      })
    } catch (requestError) {
      const detail = requestError.response?.data?.new_password?.[0]
        || requestError.response?.data?.detail
      setError(detail || 'We could not reset your password. Request a new reset link and try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <AuthLayout
      title="Choose a new password"
      description="Use a strong password that you do not use on another site."
    >
      <form onSubmit={handleSubmit} noValidate>
        {error && (
          <div role="alert" className="mb-5 flex gap-3 text-sm text-[var(--color-danger)]">
            <AlertCircle size={18} className="mt-0.5 shrink-0" />
            {error}
          </div>
        )}
        <div className="space-y-5">
          <PasswordInput
            id="password-reset-new"
            label="New password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <PasswordInput
            id="password-reset-confirm"
            label="Confirm new password"
            autoComplete="new-password"
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
          />
        </div>
        <Button
          type="submit"
          className="mt-6 w-full"
          disabled={isSubmitting || !password || !confirmation || !uid || !token}
        >
          {isSubmitting && <LoaderCircle size={17} className="animate-spin" />}
          {isSubmitting ? 'Saving…' : 'Reset password'}
        </Button>
        <p className="mt-5 text-center text-sm text-[var(--color-muted)]">
          Need a new link?{' '}
          <Link to="/forgot-password" className="font-semibold text-[var(--color-action)] hover:underline">
            Request another reset email
          </Link>
        </p>
      </form>
    </AuthLayout>
  )
}
