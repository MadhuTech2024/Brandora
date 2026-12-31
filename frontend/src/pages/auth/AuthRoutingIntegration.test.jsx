import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { GuestRoute } from '../../components/auth/GuestRoute'
import { ProtectedRoute } from '../../components/auth/ProtectedRoute'
import { RoleBasedRoute } from '../../components/auth/RoleBasedRoute'
import { AuthProvider } from '../../context/AuthProvider'
import { LoginPage } from './LoginPage'

const mocks = vi.hoisted(() => ({
  login: vi.fn(),
  refreshSession: vi.fn(),
}))

vi.mock('../../services/authService', () => ({
  authService: {
    login: mocks.login,
    refreshSession: mocks.refreshSession,
    register: vi.fn(),
    logout: vi.fn(),
  },
}))

function renderAuthRoutes(initialEntry = '/login') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<p>Public landing page</p>} />
          <Route element={<GuestRoute />}>
            <Route path="/login" element={<LoginPage />} />
          </Route>
          <Route element={<ProtectedRoute />}>
            <Route element={<RoleBasedRoute allowedRole="ADVERTISER" />}>
              <Route path="/advertiser" element={<p>Advertiser dashboard</p>} />
            </Route>
            <Route element={<RoleBasedRoute allowedRole="CREATOR" />}>
              <Route path="/creator" element={<p>Creator dashboard</p>} />
            </Route>
          </Route>
          <Route path="/unauthorized" element={<p>Access unavailable</p>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  )
}

describe('Auth routing integration', () => {
  beforeEach(() => {
    mocks.login.mockReset()
    mocks.refreshSession.mockReset()
  })

  it('redirects advertiser login to the advertiser dashboard', async () => {
    const user = userEvent.setup()
    mocks.refreshSession.mockResolvedValue(null)
    mocks.login.mockResolvedValue({
      access: 'access-token',
      user: { id: 10, email: 'brand@example.com', role: 'ADVERTISER' },
    })

    renderAuthRoutes('/login')

    await user.type(await screen.findByLabelText('Email address'), 'brand@example.com')
    await user.type(screen.getByLabelText('Password'), 'StrongPass123!')
    fireEvent.submit(screen.getByRole('button', { name: 'Sign in' }).closest('form'))

    expect(await screen.findByText('Advertiser dashboard')).toBeInTheDocument()
    expect(screen.queryByText('Public landing page')).not.toBeInTheDocument()
  })

  it('redirects advertiser login with lowercase role to the advertiser dashboard', async () => {
    const user = userEvent.setup()
    mocks.refreshSession.mockResolvedValue(null)
    mocks.login.mockResolvedValue({
      access: 'access-token',
      user: { id: 11, email: 'brand2@example.com', role: 'advertiser' },
    })

    renderAuthRoutes('/login')

    await user.type(await screen.findByLabelText('Email address'), 'brand2@example.com')
    await user.type(screen.getByLabelText('Password'), 'StrongPass123!')
    fireEvent.submit(screen.getByRole('button', { name: 'Sign in' }).closest('form'))

    expect(await screen.findByText('Advertiser dashboard')).toBeInTheDocument()
  })

  it('redirects creator login to the creator dashboard', async () => {
    const user = userEvent.setup()
    mocks.refreshSession.mockResolvedValue(null)
    mocks.login.mockResolvedValue({
      access: 'access-token',
      user: { id: 12, email: 'creator@example.com', role: 'CREATOR' },
    })

    renderAuthRoutes('/login')

    await user.type(await screen.findByLabelText('Email address'), 'creator@example.com')
    await user.type(screen.getByLabelText('Password'), 'StrongPass123!')
    fireEvent.submit(screen.getByRole('button', { name: 'Sign in' }).closest('form'))

    expect(await screen.findByText('Creator dashboard')).toBeInTheDocument()
  })

  it('prevents unauthenticated users from accessing protected dashboards', async () => {
    mocks.refreshSession.mockResolvedValue(null)

    renderAuthRoutes('/advertiser')

    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument()
    expect(screen.queryByText('Advertiser dashboard')).not.toBeInTheDocument()
  })

  it('preserves the authenticated advertiser session across a page refresh', async () => {
    mocks.refreshSession.mockResolvedValue({
      access: 'refreshed-access-token',
      user: { id: 10, email: 'brand@example.com', role: 'ADVERTISER' },
    })

    renderAuthRoutes('/advertiser')

    expect(await screen.findByText('Advertiser dashboard')).toBeInTheDocument()
  })

  it('redirects authenticated users with a missing role to unauthorized instead of landing', async () => {
    const user = userEvent.setup()
    mocks.refreshSession.mockResolvedValue(null)
    mocks.login.mockResolvedValue({
      access: 'access-token',
      user: { id: 13, email: 'norole@example.com', role: '' },
    })

    renderAuthRoutes('/login')

    await user.type(await screen.findByLabelText('Email address'), 'norole@example.com')
    await user.type(screen.getByLabelText('Password'), 'StrongPass123!')
    fireEvent.submit(screen.getByRole('button', { name: 'Sign in' }).closest('form'))

    expect(await screen.findByText('Access unavailable')).toBeInTheDocument()
    expect(screen.queryByText('Public landing page')).not.toBeInTheDocument()
  })

  it('shows the login form when visiting /login without authentication or after a refresh failure', async () => {
    mocks.refreshSession.mockRejectedValue(new Error('Network Error'))

    renderAuthRoutes('/login')

    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument()
    expect(screen.queryByText('Access unavailable')).not.toBeInTheDocument()
  })

  it('clears incomplete restored sessions without a valid role and allows /login access', async () => {
    mocks.refreshSession.mockResolvedValue({
      access: 'stale-token',
      user: { id: 13, email: 'norole@example.com', role: '' },
    })

    renderAuthRoutes('/login')

    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument()
    expect(screen.queryByText('Access unavailable')).not.toBeInTheDocument()
  })

  it('redirects an already authenticated advertiser from /login to the advertiser dashboard', async () => {
    mocks.refreshSession.mockResolvedValue({
      access: 'access-token',
      user: { id: 10, email: 'brand@example.com', role: 'ADVERTISER' },
    })

    renderAuthRoutes('/login')

    expect(await screen.findByText('Advertiser dashboard')).toBeInTheDocument()
  })

  it('redirects an already authenticated creator from /login to the creator dashboard', async () => {
    mocks.refreshSession.mockResolvedValue({
      access: 'access-token',
      user: { id: 12, email: 'creator@example.com', role: 'CREATOR' },
    })

    renderAuthRoutes('/login')

    expect(await screen.findByText('Creator dashboard')).toBeInTheDocument()
  })

  it('does not prematurely redirect while authentication state is loading', () => {
    mocks.refreshSession.mockImplementation(() => new Promise(() => {}))

    renderAuthRoutes('/login')

    expect(screen.getByText('Restoring your session…')).toBeInTheDocument()
    expect(screen.queryByText('Access unavailable')).not.toBeInTheDocument()
  })
})
