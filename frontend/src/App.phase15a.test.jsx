import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import App from './App'

const mocks = vi.hoisted(() => ({
  user: null,
}))

vi.mock('./hooks/useAuth', () => ({
  useAuth: () => ({
    user: mocks.user,
    isAuthenticated: Boolean(mocks.user),
    isLoading: false,
    sessionError: '',
    retrySession: vi.fn(),
    logout: vi.fn(),
  }),
}))

vi.mock('./services/analyticsService', () => ({
  analyticsService: {
    creatorOverview: vi.fn().mockResolvedValue({
      total_collaborations: 0,
      active_collaborations: 0,
      completed_collaborations: 0,
      earnings: { confirmed_by_currency: {} },
      pending_applications: 0,
      accepted_applications: 0,
      rejected_applications: 0,
      withdrawn_applications: 0,
    }),
    creatorEarnings: vi.fn().mockResolvedValue({
      available_by_currency: {},
      pending_by_currency: {},
    }),
    creatorCollaborations: vi.fn().mockResolvedValue({ status_distribution: {} }),
    creatorReviews: vi.fn().mockResolvedValue({ average_rating: null, total_reviews: 0 }),
    organizationOverview: vi.fn().mockResolvedValue({
      campaigns: { total: 0, active: 0, completed: 0 },
    }),
    organizationApplications: vi.fn().mockResolvedValue({
      conversion_rate: 0,
      status_distribution: {},
    }),
    organizationSpending: vi.fn().mockResolvedValue({
      successful_spending_by_currency: {},
      pending_payments_by_currency: {},
      failed_payments_by_currency: {},
      refunds_by_currency: {},
    }),
  },
}))

describe('Phase 15A analytics route isolation', () => {
  beforeEach(() => {
    mocks.user = null
  })

  it('renders creator analytics for a creator direct URL', async () => {
    mocks.user = { id: 1, role: 'CREATOR', full_name: 'Creator' }
    render(
      <MemoryRouter initialEntries={['/creator/analytics']}>
        <App />
      </MemoryRouter>,
    )
    expect(await screen.findByText('Creator analytics')).toBeInTheDocument()
  })

  it('renders organization analytics for an advertiser direct URL', async () => {
    mocks.user = { id: 2, role: 'ADVERTISER', full_name: 'Advertiser' }
    render(
      <MemoryRouter initialEntries={['/advertiser/analytics']}>
        <App />
      </MemoryRouter>,
    )
    expect(await screen.findByText('Performance overview')).toBeInTheDocument()
  })

  it('does not expose analytics to an unauthenticated direct URL', () => {
    render(
      <MemoryRouter initialEntries={['/creator/analytics']}>
        <App />
      </MemoryRouter>,
    )
    expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeInTheDocument()
  })
})
