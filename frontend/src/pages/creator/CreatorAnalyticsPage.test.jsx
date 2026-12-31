import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { CreatorAnalyticsPage } from './CreatorAnalyticsPage'

const mocks = vi.hoisted(() => ({
  overview: vi.fn(),
  earnings: vi.fn(),
  collaborations: vi.fn(),
  reviews: vi.fn(),
}))

vi.mock('../../services/analyticsService', () => ({
  analyticsService: {
    creatorOverview: mocks.overview,
    creatorEarnings: mocks.earnings,
    creatorCollaborations: mocks.collaborations,
    creatorReviews: mocks.reviews,
  },
}))

describe('CreatorAnalyticsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.overview.mockResolvedValue({
      total_collaborations: 3,
      active_collaborations: 2,
      completed_collaborations: 1,
      pending_applications: 1,
      accepted_applications: 2,
      rejected_applications: 1,
      withdrawn_applications: 0,
      earnings: { confirmed_by_currency: { USD: '250.00' } },
      completed_payouts: {},
    })
    mocks.earnings.mockResolvedValue({
      available_by_currency: { USD: '150.00' },
      pending_by_currency: { USD: '100.00' },
    })
    mocks.collaborations.mockResolvedValue({ status_distribution: { COMPLETED: 1 } })
    mocks.reviews.mockResolvedValue({
      average_rating: '4.5',
      total_reviews: 2,
      rating_distribution: { 1: 0, 2: 0, 3: 0, 4: 1, 5: 1 },
      recent_feedback: [{ id: 1, rating: 5, feedback: 'Clear communication.' }],
    })
  })

  it('renders actual overview metrics and portfolio limitation', async () => {
    render(<CreatorAnalyticsPage />)
    expect(await screen.findByText('3')).toBeInTheDocument()
    expect(screen.getByText('Total collaborations')).toBeInTheDocument()
    expect(screen.getByText(/No impression or reach metrics are fabricated/)).toBeInTheDocument()
  })

  it('reloads when the date range changes', async () => {
    render(<CreatorAnalyticsPage />)
    await screen.findByText('Total collaborations')
    fireEvent.change(screen.getByLabelText('Date range'), { target: { value: '90d' } })
    await waitFor(() => {
      expect(mocks.overview).toHaveBeenLastCalledWith({ period: '90d' })
    })
  })

  it('shows review distribution and real recent feedback', async () => {
    render(<CreatorAnalyticsPage />)
    expect(await screen.findByText('Reviews')).toBeInTheDocument()
    expect(screen.getByText(/Clear communication\./)).toBeInTheDocument()
    expect(screen.getByText('5★ 1')).toBeInTheDocument()
  })
})
