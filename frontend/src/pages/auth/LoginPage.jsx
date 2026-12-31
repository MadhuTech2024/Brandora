import { AlertCircle, LoaderCircle } from 'lucide-react'
import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'

import { PasswordInput } from '../../components/auth/PasswordInput'
import { AuthLayout } from '../../layouts/AuthLayout'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { useAuth } from '../../hooks/useAuth'
import { getRoleHome, getSafeRedirect, normalizeApiErrors } from '../../utils/authHelpers'

export function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [values, setValues] = useState({ email: '', password: '' })
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const update = (field, value) => {
    setValues((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: undefined }))
    setFormError('')
  }

  const validate = () => {
    const nextErrors = {}
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) {
      nextErrors.email = 'Enter a valid email address.'
    }
    if (!values.password) nextErrors.password = 'Enter your password.'
    setErrors(nextErrors)
    return Object.keys(nextErrors).length === 0
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (!validate()) return

    setIsSubmitting(true)
    setFormError('')
    try {
      const user = await login(values)
      const destination = getSafeRedirect(location.search) || getRoleHome(user.role)
      navigate(destination, { replace: true })
    } catch (error) {
      const normalized = normalizeApiErrors(error)
      setErrors(normalized.fields)
      setFormError(normalized.form)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <AuthLayout
      title="Welcome back"
      description="Sign in to continue to your AdConnect workspace."
    >
      <form onSubmit={handleSubmit} noValidate>
        {formError && (
          <div
            role="alert"
            className="mb-5 flex gap-3 rounded-[var(--radius-md)] border border-[var(--color-danger-soft)] bg-[var(--color-danger-soft)] p-3 text-sm text-[var(--color-danger)]"
          >
            <AlertCircle size={18} className="mt-0.5 shrink-0" />
            {formError}
          </div>
        )}
        {location.state?.notice && (
          <p role="status" className="mb-5 rounded-[var(--radius-md)] bg-[var(--color-warning-soft)] p-3 text-sm text-[var(--color-ink)]">
            {location.state.notice}
          </p>
        )}
        <div className="space-y-5">
          <Input
            id="login-email"
            label="Email address"
            type="email"
            autoComplete="email"
            value={values.email}
            onChange={(event) => update('email', event.target.value)}
            error={errors.email}
            placeholder="you@company.com"
          />
          <PasswordInput
            id="login-password"
            label="Password"
            autoComplete="current-password"
            value={values.password}
            onChange={(event) => update('password', event.target.value)}
            error={errors.password}
          />
        </div>
        <div className="mt-5 flex items-center justify-between">
          <span className="text-xs text-[var(--color-muted)]">Secure session access</span>
          <Link
            to="/forgot-password"
            className="text-sm font-semibold text-[var(--color-action)] hover:underline"
          >
            Forgot password?
          </Link>
        </div>
        <Button type="submit" className="mt-6 w-full" disabled={isSubmitting}>
          {isSubmitting && <LoaderCircle size={17} className="animate-spin" />}
          {isSubmitting ? 'Signing in…' : 'Sign in'}
        </Button>
        <p className="mt-6 text-center text-sm text-[var(--color-muted)]">
          New to AdConnect?{' '}
          <Link to="/register" className="font-semibold text-[var(--color-action)] hover:underline">
            Create an account
          </Link>
        </p>
      </form>
    </AuthLayout>
  )
}
