import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'

import { CreatorMarketplacePage } from './CreatorMarketplacePage'
import { CreatorProfilePage } from './CreatorProfilePage'

vi.mock('../../hooks/useAuth', () => ({
  useAuth: () => ({ user: null }),
}))

vi.mock('../../services/creatorService', () => ({
  creatorService: {
    getCampaigns: vi.fn().mockResolvedValue({
      count: 1,
      next: null,
      previous: null,
      results: [{
        id: 8,
        title: 'Organic skincare launch',
        description: 'Promote a natural skincare collection.',
        category: 'Beauty',
        status: 'PUBLISHED',
        budget: '2500.00',
        end_date: '2027-01-15',
        advertiser_name: 'Glow Naturals',
        advertiser_logo: '',
        advertiser_location: '',
      }],
    }),
    listData: (response) => response.data?.results ?? response.data ?? [],
  },
}))

vi.mock('../../services/connectionService', () => ({
  connectionService: {
    getCreatorProfile: vi.fn().mockResolvedValue({
      id: 42,
      display_name: 'Private creator',
      visibility: 'PRIVATE',
      is_private: true,
    }),
    getStatus: vi.fn().mockResolvedValue(null),
  },
}))

describe('public creator discovery routes', () => {
  it('loads published campaigns from the marketplace API', async () => {
    render(
      <MemoryRouter initialEntries={['/creators']}>
        <CreatorMarketplacePage />
      </MemoryRouter>,
    )

    expect(await screen.findByRole('heading', { name: 'Published campaigns' })).toBeInTheDocument()
    expect(await screen.findByText('Organic skincare launch')).toBeInTheDocument()
    expect(screen.getByText('Glow Naturals')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'View campaign details' })).toHaveAttribute(
      'href',
      '/campaigns/8',
    )
  })

  it('shows a privacy-safe private profile state without private fields', async () => {
    render(
      <MemoryRouter initialEntries={['/creators/42']}>
        <Routes>
          <Route path="/creators/:creatorId" element={<CreatorProfilePage />} />
        </Routes>
      </MemoryRouter>,
    )

    expect(await screen.findByRole('heading', { name: 'Private creator' })).toBeInTheDocument()
    expect(screen.getByText(/Private biography and portfolio information are not available/)).toBeInTheDocument()
  })
})
