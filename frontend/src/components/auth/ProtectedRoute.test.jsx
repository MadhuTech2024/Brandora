import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ProtectedRoute } from './ProtectedRoute'

const { authState } = vi.hoisted(() => ({
  authState: {
    isAuthenticated: false,
    isLoading: false,
    sessionError: '',
    retrySession: vi.fn(),
  },
}))

vi.mock('../../hooks/useAuth', () => ({
  useAuth: () => authState,
}))

describe('ProtectedRoute', () => {
  beforeEach(() => {
    authState.isAuthenticated = false
    authState.isLoading = false
    authState.sessionError = ''
    authState.retrySession.mockReset()
  })

  it('redirects unauthenticated users to login with a safe return path', async () => {
    render(
      <MemoryRouter initialEntries={['/advertiser']}>
        <Routes>
          <Route element={<ProtectedRoute />}>
            <Route path="/advertiser" element={<p>Advertiser workspace</p>} />
          </Route>
          <Route path="/login" element={<p>Login page</p>} />
        </Routes>
      </MemoryRouter>,
    )

    expect(await screen.findByText('Login page')).toBeInTheDocument()
  })

  it('keeps the protected route blocked with a retry option when session verification is unavailable', async () => {
    const user = userEvent.setup()
    authState.isAuthenticated = true
    authState.sessionError = 'We could not verify your session.'

    render(
      <MemoryRouter initialEntries={['/advertiser']}>
        <Routes>
          <Route element={<ProtectedRoute />}>
            <Route path="/advertiser" element={<p>Advertiser workspace</p>} />
          </Route>
          <Route path="/login" element={<p>Login page</p>} />
        </Routes>
      </MemoryRouter>,
    )

    expect(await screen.findByRole('heading', { name: 'Your session could not be checked' })).toBeInTheDocument()
    expect(screen.queryByText('Advertiser workspace')).not.toBeInTheDocument()
    expect(screen.queryByText('Login page')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(authState.retrySession).toHaveBeenCalledOnce()
  })
})
