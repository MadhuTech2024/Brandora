import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { AdvertiserAnalyticsPage } from './AdvertiserAnalyticsPage'

const mocks = vi.hoisted(() => ({
  overview: vi.fn(),
  applications: vi.fn(),
  spending: vi.fn(),
}))

vi.mock('../../services/analyticsService', () => ({
  analyticsService: {
    organizationOverview: mocks.overview,
    organizationApplications: mocks.applications,
    organizationSpending: mocks.spending,
  },
}))

describe('AdvertiserAnalyticsPage reputation metrics', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.overview.mockResolvedValue({
      campaigns: { total: 0, active: 0, completed: 0 },
      applications: { total: 0, conversion_rate: 0, status_distribution: {} },
      reviews: {
        average_rating: '4.50',
        total_reviews: 2,
        rating_distribution: { 1: 0, 2: 0, 3: 0, 4: 1, 5: 1 },
        recent_feedback: [{ id: 1, rating: 5, feedback: 'Clear and timely.' }],
      },
    })
    mocks.applications.mockResolvedValue({ conversion_rate: 0, status_distribution: {} })
    mocks.spending.mockResolvedValue({})
  })

  it('shows published reputation metrics and recent feedback', async () => {
    render(<AdvertiserAnalyticsPage />)
    expect(await screen.findByText('Creator reputation')).toBeInTheDocument()
    expect(screen.getByText('2 published reviews')).toBeInTheDocument()
    expect(screen.getByText(/Clear and timely\./)).toBeInTheDocument()
    expect(screen.getByText('4★ 1')).toBeInTheDocument()
  })
})
