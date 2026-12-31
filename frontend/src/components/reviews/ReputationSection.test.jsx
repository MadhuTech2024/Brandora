import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ReputationSection } from './ReputationSection'

const mocks = vi.hoisted(() => ({
  user: null,
  submitReport: vi.fn(),
}))

vi.mock('../../hooks/useAuth', () => ({
  useAuth: () => ({ user: mocks.user }),
}))

vi.mock('../../services/moderationService', () => ({
  moderationService: { submitReport: mocks.submitReport },
}))

describe('ReputationSection', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.user = null
  })

  it('renders a clear empty state without a fake rating', () => {
    render(
      <ReputationSection
        data={{
          reputation: {
            average_rating: null,
            review_count: 0,
            rating_distribution: {},
            dimensions: {},
          },
          results: [],
        }}
      />,
    )
    expect(screen.getByText('No published reviews yet.')).toBeInTheDocument()
  })

  it('renders average, count, distribution, and published review cards', () => {
    render(
      <ReputationSection
        data={{
          reputation: {
            average_rating: '4.50',
            review_count: 2,
            rating_distribution: { 1: 0, 2: 0, 3: 0, 4: 1, 5: 1 },
            dimensions: { communication: 4.5 },
          },
          results: [
            { id: 1, reviewer_name: 'Test Creator', rating: 5, feedback: 'Great work.' },
          ],
        }}
      />,
    )
    expect(screen.getAllByText('4.5').length).toBeGreaterThanOrEqual(1)
    expect(screen.getByText('2 published reviews')).toBeInTheDocument()
    expect(screen.getByText('communication')).toBeInTheDocument()
    expect(screen.getByText('Great work.')).toBeInTheDocument()
  })

  it('allows authenticated users to report a published review', async () => {
    const user = userEvent.setup()
    mocks.user = { id: 8, role: 'CREATOR' }
    mocks.submitReport.mockResolvedValue({ id: 44 })
    render(
      <ReputationSection
        data={{
          reputation: {
            average_rating: '4.50',
            review_count: 1,
            rating_distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 1 },
            dimensions: {},
          },
          results: [{ id: 18, reviewer_name: 'Organization', rating: 5, feedback: 'Great work.' }],
        }}
      />,
    )

    await user.click(screen.getByRole('button', { name: 'Report review' }))
    await user.click(screen.getByRole('button', { name: 'Submit report' }))
    await waitFor(() => {
      expect(mocks.submitReport).toHaveBeenCalledWith({
        target_type: 'REVIEW',
        target_id: 18,
        category: 'INAPPROPRIATE',
        description: '',
      })
    })
    expect(await screen.findByRole('status')).toHaveTextContent('Report submitted for moderator review.')
  })

  it('filters published reviews and exposes accessible pagination controls', async () => {
    const user = userEvent.setup()
    const onPageChange = vi.fn()
    const onRatingFilterChange = vi.fn()
    render(
      <ReputationSection
        data={{
          count: 13,
          next: 'next-page',
          previous: null,
          reputation: {
            average_rating: '4.50',
            review_count: 13,
            rating_distribution: { 1: 0, 2: 1, 3: 1, 4: 5, 5: 6 },
            dimensions: {},
          },
          results: [{ id: 1, reviewer_name: 'Organization', rating: 5, feedback: 'Clear.' }],
        }}
        onPageChange={onPageChange}
        onRatingFilterChange={onRatingFilterChange}
      />,
    )

    await user.selectOptions(screen.getByLabelText('Filter published reviews by rating'), '4')
    await user.click(screen.getByRole('button', { name: 'Next reviews' }))
    expect(onRatingFilterChange).toHaveBeenCalledWith('4')
    expect(onPageChange).toHaveBeenCalledWith(2)
    expect(screen.getByRole('button', { name: 'Previous reviews' })).toBeDisabled()
  })
})
