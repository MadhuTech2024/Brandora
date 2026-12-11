import { AlertCircle, LoaderCircle } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'

import { PasswordInput } from '../../components/auth/PasswordInput'
import { AuthLayout } from '../../layouts/AuthLayout'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { useAuth } from '../../hooks/useAuth'
import { getRoleHome, normalizeApiErrors } from '../../utils/authHelpers'

const initialValues = {
  full_name: '',
  email: '',
  password: '',
  confirm_password: '',
  role: 'ADVERTISER',
  organization_name: '',
  creator_display_name: '',
}

export function RegisterPage() {
  const { register } = useAuth()
  const navigate = useNavigate()
  const [values, setValues] = useState(initialValues)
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
    if (values.full_name.trim().split(/\s+/).length < 2) {
      nextErrors.full_name = 'Enter your first and last name.'
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) {
      nextErrors.email = 'Enter a valid email address.'
    }
    if (values.password.length < 8) {
      nextErrors.password = 'Use at least 8 characters.'
    } else if (!/[A-Za-z]/.test(values.password) || !/\d/.test(values.password)) {
      nextErrors.password = 'Include at least one letter and one number.'
    }
    if (values.confirm_password !== values.password) {
      nextErrors.confirm_password = 'Passwords do not match.'
    }
    if (values.role === 'ADVERTISER' && !values.organization_name.trim()) {
      nextErrors.organization_name = 'Enter your organization or brand name.'
    }
    if (values.role === 'CREATOR' && !values.creator_display_name.trim()) {
      nextErrors.creator_display_name = 'Enter your creator display name.'
    }
    setErrors(nextErrors)
    return Object.keys(nextErrors).length === 0
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (!validate()) return

    setIsSubmitting(true)
    setFormError('')
    try {
      const { confirm_password: _confirmPassword, ...payload } = values
      const user = await register(payload)
      navigate(getRoleHome(user.role), { replace: true })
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
      title="Create your account"
      description="Choose the account that matches how you will use AdConnect."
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

        <fieldset>
          <legend className="mb-2 text-sm font-semibold text-[var(--color-ink)]">
            Account type
          </legend>
          <div className="grid grid-cols-2 gap-3">
            {[
              ['ADVERTISER', 'Advertiser', 'Discover creators and manage campaigns'],
              ['CREATOR', 'Creator', 'Showcase work and receive requests'],
            ].map(([value, label, description]) => (
              <label
                key={value}
                className={`cursor-pointer rounded-[var(--radius-md)] border p-3 transition-colors ${
                  values.role === value
                    ? 'border-[var(--color-action)] bg-[var(--color-action-soft)]'
                    : 'border-[var(--color-border)] bg-white hover:border-[#C8CFD8]'
                }`}
              >
                <input
                  type="radio"
                  name="role"
                  value={value}
                  checked={values.role === value}
                  onChange={() => update('role', value)}
                  className="sr-only"
                  tabIndex={-1}
                />
                <span className="block text-sm font-bold text-[var(--color-ink)]">{label}</span>
                <span className="mt-1 block text-xs leading-5 text-[var(--color-muted)]">
                  {description}
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="mt-5 space-y-5">
          <Input
            id="register-full-name"
            label="Full name"
            autoComplete="name"
            value={values.full_name}
            onChange={(event) => update('full_name', event.target.value)}
            error={errors.full_name}
          />
          <Input
            id="register-email"
            label="Email address"
            type="email"
            autoComplete="email"
            value={values.email}
            onChange={(event) => update('email', event.target.value)}
            error={errors.email}
          />
          {values.role === 'ADVERTISER' ? (
            <Input
              id="register-organization"
              label="Organization or brand name"
              autoComplete="organization"
              value={values.organization_name}
              onChange={(event) => update('organization_name', event.target.value)}
              error={errors.organization_name}
            />
          ) : (
            <Input
              id="register-display-name"
              label="Creator display name"
              value={values.creator_display_name}
              onChange={(event) => update('creator_display_name', event.target.value)}
              error={errors.creator_display_name}
            />
          )}
          <PasswordInput
            id="register-password"
            label="Password"
            autoComplete="new-password"
            value={values.password}
            onChange={(event) => update('password', event.target.value)}
            error={errors.password}
            hint="Use 8+ characters with a letter and number."
          />
          <PasswordInput
            id="register-confirm-password"
            label="Confirm password"
            autoComplete="new-password"
            value={values.confirm_password}
            onChange={(event) => update('confirm_password', event.target.value)}
            error={errors.confirm_password}
          />
        </div>

        <Button type="submit" className="mt-6 w-full" disabled={isSubmitting}>
          {isSubmitting && <LoaderCircle size={17} className="animate-spin" />}
          {isSubmitting ? 'Creating account…' : 'Create account'}
        </Button>
        <p className="mt-6 text-center text-sm text-[var(--color-muted)]">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-[var(--color-action)] hover:underline">
            Sign in
          </Link>
        </p>
      </form>
    </AuthLayout>
  )
}
