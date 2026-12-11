import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { CreatorDeliverablesPage } from './CreatorDeliverablesPage'

const { getDeliverables, submitDeliverable } = vi.hoisted(() => ({
  getDeliverables: vi.fn(),
  submitDeliverable: vi.fn(),
}))

vi.mock('../../services/creatorService', () => ({
  creatorService: {
    getDeliverables,
    submitDeliverable,
    listData: (response) => response.data?.results ?? response.data ?? [],
  },
}))

describe('CreatorDeliverablesPage', () => {
  beforeEach(() => {
    getDeliverables.mockReset()
    submitDeliverable.mockReset()
  })

  it('submits a deliverable URL and note', async () => {
    const user = userEvent.setup()
    getDeliverables.mockResolvedValue({
      results: [
        {
          id: 2,
          title: 'Product review',
          campaign_title: 'Spring launch',
          deliverable_type: 'Video',
          content_url: '',
          notes: '',
          status: 'DRAFT',
          review_notes: '',
        },
      ],
    })
    submitDeliverable.mockResolvedValue({ status: 'SUBMITTED' })
    render(<CreatorDeliverablesPage />)

    await screen.findByText('Product review')
    await user.click(screen.getByRole('button', { name: 'Submit work' }))
    await user.type(screen.getByLabelText('Content URL'), 'https://example.com/review')
    await user.type(screen.getByLabelText('Submission note'), 'Initial submission.')
    await user.click(screen.getByRole('button', { name: 'Submit' }))

    expect(submitDeliverable).toHaveBeenCalledWith(2, {
      content_url: 'https://example.com/review',
      notes: 'Initial submission.',
    })
  })
})
