import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { useAuth } from '../hooks/useAuth'
import { AuthProvider } from './AuthProvider'

const { refreshSession } = vi.hoisted(() => ({
  refreshSession: vi.fn(),
}))

vi.mock('../services/authService', () => ({
  authService: {
    refreshSession,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
  },
}))

function AuthState() {
  const { isLoading, isAuthenticated, user, sessionError, refreshSession } = useAuth()

  if (isLoading) return <p>Loading session</p>
  return (
    <>
      <p>{isAuthenticated ? user.email : 'Signed out'}</p>
      {sessionError && <p role="alert">{sessionError}</p>}
      <button type="button" onClick={refreshSession}>Retry session</button>
    </>
  )
}

describe('AuthProvider', () => {
  beforeEach(() => refreshSession.mockReset())

  it('restores a valid session on startup', async () => {
    refreshSession.mockResolvedValue({
      user: { email: 'alex@example.com', role: 'ADVERTISER' },
    })

    render(
      <AuthProvider>
        <AuthState />
      </AuthProvider>,
    )

    expect(screen.getByText('Loading session')).toBeInTheDocument()
    expect(await screen.findByText('alex@example.com')).toBeInTheDocument()
  })

  it('clears an expired session without exposing protected state', async () => {
    refreshSession.mockResolvedValue(null)

    render(
      <AuthProvider>
        <AuthState />
      </AuthProvider>,
    )

    expect(await screen.findByText('Signed out')).toBeInTheDocument()
  })

  it('clears an incomplete session missing a valid role', async () => {
    refreshSession.mockResolvedValue({
      user: { email: 'norole@example.com', role: '' },
    })

    render(
      <AuthProvider>
        <AuthState />
      </AuthProvider>,
    )

    expect(await screen.findByText('Signed out')).toBeInTheDocument()
  })

  it('preserves the current user when a refresh fails temporarily', async () => {
    const user = userEvent.setup()
    refreshSession
      .mockResolvedValueOnce({
        user: { email: 'alex@example.com', role: 'ADVERTISER' },
      })
      .mockRejectedValueOnce(new Error('Network Error'))

    render(
      <AuthProvider>
        <AuthState />
      </AuthProvider>,
    )

    expect(await screen.findByText('alex@example.com')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Retry session' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'We could not reach the server.',
    )
    expect(screen.getByText('alex@example.com')).toBeInTheDocument()
  })

  it('allows retrying session restoration after a temporary failure', async () => {
    const user = userEvent.setup()
    refreshSession
      .mockRejectedValueOnce(new Error('Network Error'))
      .mockResolvedValueOnce({
        user: { email: 'alex@example.com', role: 'ADVERTISER' },
      })

    render(
      <AuthProvider>
        <AuthState />
      </AuthProvider>,
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'We could not reach the server.',
    )
    await user.click(screen.getByRole('button', { name: 'Retry session' }))
    expect(await screen.findByText('alex@example.com')).toBeInTheDocument()
  })
})
