import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'

import { RoleBasedRoute } from '../auth/RoleBasedRoute'

vi.mock('../../hooks/useAuth', () => ({
  useAuth: () => ({
    isLoading: false,
    user: { role: 'ADVERTISER' },
  }),
}))

describe('Creator route protection', () => {
  it('redirects advertisers away from creator-only routes', async () => {
    render(
      <MemoryRouter initialEntries={['/creator']}>
        <Routes>
          <Route element={<RoleBasedRoute allowedRole="CREATOR" />}>
            <Route path="/creator" element={<p>Creator workspace</p>} />
          </Route>
          <Route path="/advertiser" element={<p>Advertiser workspace</p>} />
        </Routes>
      </MemoryRouter>,
    )

    expect(await screen.findByText('Advertiser workspace')).toBeInTheDocument()
  })
})
