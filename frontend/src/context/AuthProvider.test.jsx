import { render, screen, waitFor } from '@testing-library/react'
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
  const { isLoading, isAuthenticated, user } = useAuth()

  if (isLoading) return <p>Loading session</p>
  return <p>{isAuthenticated ? user.email : 'Signed out'}</p>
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

    await waitFor(() => {
      expect(screen.getByText('Signed out')).toBeInTheDocument()
    })
  })
})
