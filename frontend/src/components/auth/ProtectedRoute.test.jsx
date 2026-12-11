import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'

import { ProtectedRoute } from './ProtectedRoute'

vi.mock('../../hooks/useAuth', () => ({
  useAuth: () => ({ isAuthenticated: false, isLoading: false }),
}))

describe('ProtectedRoute', () => {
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
})
