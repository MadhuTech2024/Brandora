import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { AdvertiserDashboard } from './AdvertiserDashboard'

const {
  getAdvertiserProfile,
  getDashboard,
  getCampaigns,
  getManagedApplications,
} = vi.hoisted(() => ({
  getAdvertiserProfile: vi.fn(),
  getDashboard: vi.fn(),
  getCampaigns: vi.fn(),
  getManagedApplications: vi.fn(),
}))

vi.mock('../../hooks/useAuth', () => ({
  useAuth: () => ({
    user: { id: 2, role: 'ADVERTISER', full_name: 'Brand Owner' },
  }),
}))

vi.mock('../../services/advertiserService', () => ({
  advertiserService: {
    getAdvertiserProfile,
    getDashboard,
    getCampaigns,
    getManagedApplications,
    listData: (response) => response.data?.results ?? response.data ?? [],
  },
}))

describe('AdvertiserDashboard', () => {
  beforeEach(() => {
    getAdvertiserProfile.mockReset()
    getDashboard.mockReset()
    getCampaigns.mockReset()
    getManagedApplications.mockReset()

    getAdvertiserProfile.mockResolvedValue({
      business_name: 'Northstar Labs',
      industry: 'Technology',
    })
    getDashboard.mockResolvedValue({
      total_campaigns: 1,
      active_campaigns: 1,
      completed_campaigns: 0,
      pending_requests: 0,
      pending_applications: 2,
      total_budget: '5000.00',
    })
    getCampaigns.mockResolvedValue({
      results: [
        {
          id: 8,
          title: 'Spring launch',
          budget: '5000.00',
          collaboration_count: 0,
          status: 'PUBLISHED',
        },
      ],
    })
  })

  it('displays pending applications count and recent creator requests', async () => {
    getManagedApplications.mockResolvedValue({
      results: [
        {
          id: 14,
          campaign_id: 8,
          campaign_title: 'Spring launch',
          creator_name: 'Taylor Reed',
          status: 'PENDING',
          created_at: '2026-12-10T10:00:00Z',
        },
      ],
    })

    render(
      <MemoryRouter>
        <AdvertiserDashboard />
      </MemoryRouter>,
    )

    expect(await screen.findByText('Pending applications')).toBeInTheDocument()
    expect(screen.getByText('2')).toBeInTheDocument()
    expect(await screen.findByText('Taylor Reed')).toBeInTheDocument()
    expect(screen.getByText(/Spring launch ·/)).toBeInTheDocument()
    expect(screen.getByText('Pending')).toBeInTheDocument()
  })

  it('renders an error panel when applications fail to load', async () => {
    getManagedApplications.mockRejectedValue({
      response: { status: 500, data: {} },
    })

    render(
      <MemoryRouter>
        <AdvertiserDashboard />
      </MemoryRouter>,
    )

    expect(
      await screen.findByText('The server could not complete the request. Try again in a moment.'),
    ).toBeInTheDocument()
    expect(screen.queryByText('No campaign applications received yet.')).not.toBeInTheDocument()
  })
})
