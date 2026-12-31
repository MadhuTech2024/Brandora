import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { authService } from '../../services/authService'
import { ForgotPasswordPage } from './ForgotPasswordPage'
import { PasswordResetPage } from './PasswordResetPage'

vi.mock('../../services/authService', () => ({
  authService: {
    requestPasswordReset: vi.fn(),
    confirmPasswordReset: vi.fn(),
  },
}))

function LoginNotice() {
  const location = useLocation()
  return <p role="status">{location.state?.notice}</p>
}

beforeEach(() => {
  vi.clearAllMocks()
  authService.requestPasswordReset.mockResolvedValue({})
  authService.confirmPasswordReset.mockResolvedValue({})
})

describe('password recovery pages', () => {
  it('shows the same generic confirmation after requesting a reset', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter initialEntries={['/forgot-password']}>
        <ForgotPasswordPage />
      </MemoryRouter>,
    )

    await user.type(screen.getByLabelText('Email address'), 'person@example.test')
    await user.click(screen.getByRole('button', { name: 'Send reset instructions' }))

    expect(await screen.findByRole('status')).toHaveTextContent(
      'If an account exists for this email, password reset instructions will be sent.',
    )
    expect(authService.requestPasswordReset).toHaveBeenCalledWith('person@example.test')
  })

  it('reports a request failure without exposing account state', async () => {
    authService.requestPasswordReset.mockRejectedValue(new Error('Network unavailable'))
    const user = userEvent.setup()
    render(
      <MemoryRouter initialEntries={['/forgot-password']}>
        <ForgotPasswordPage />
      </MemoryRouter>,
    )

    await user.type(screen.getByLabelText('Email address'), 'person@example.test')
    await user.click(screen.getByRole('button', { name: 'Send reset instructions' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'We could not submit your request. Please try again shortly.',
    )
  })

  it('does not submit mismatched passwords', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter initialEntries={['/reset-password/MQ/token-value']}>
        <Routes>
          <Route path="/reset-password/:uid/:token" element={<PasswordResetPage />} />
        </Routes>
      </MemoryRouter>,
    )

    await user.type(screen.getByLabelText('New password'), 'Password_12345!')
    await user.type(screen.getByLabelText('Confirm new password'), 'Different_12345!')
    await user.click(screen.getByRole('button', { name: 'Reset password' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('The passwords do not match.')
    expect(authService.confirmPasswordReset).not.toHaveBeenCalled()
  })

  it('submits the token and navigates to sign-in after a successful reset', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter initialEntries={['/reset-password/MQ/token-value']}>
        <Routes>
          <Route path="/reset-password/:uid/:token" element={<PasswordResetPage />} />
          <Route path="/login" element={<LoginNotice />} />
        </Routes>
      </MemoryRouter>,
    )

    await user.type(screen.getByLabelText('New password'), 'Password_12345!')
    await user.type(screen.getByLabelText('Confirm new password'), 'Password_12345!')
    await user.click(screen.getByRole('button', { name: 'Reset password' }))

    await waitFor(() => {
      expect(authService.confirmPasswordReset).toHaveBeenCalledWith({
        uid: 'MQ',
        token: 'token-value',
        new_password: 'Password_12345!',
      })
    })
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Your password has been reset. Sign in with your new password.',
    )
  })
})
