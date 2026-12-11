import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { CreatorRequestsPage } from './CreatorRequestsPage'

const { getRequests, respondToRequest } = vi.hoisted(() => ({
  getRequests: vi.fn(),
  respondToRequest: vi.fn(),
}))

vi.mock('../../services/creatorService', () => ({
  creatorService: {
    getRequests,
    respondToRequest,
    listData: (response) => response.data?.results ?? response.data ?? [],
  },
}))

describe('CreatorRequestsPage', () => {
  beforeEach(() => {
    getRequests.mockReset()
    respondToRequest.mockReset()
  })

  it('accepts a pending invitation', async () => {
    const user = userEvent.setup()
    getRequests.mockResolvedValue({
      results: [
        {
          id: 1,
          advertiser_name: 'Northstar',
          campaign_title: 'Spring launch',
          campaign_description: 'A focused launch.',
          proposed_deliverables: 'One review.',
          campaign_end_date: '2027-01-15',
          campaign_platforms: ['YouTube'],
          budget: '900.00',
          message: '',
          status: 'PENDING',
          created_at: '2026-12-10T10:00:00Z',
        },
      ],
    })
    respondToRequest.mockResolvedValue({ status: 'ACCEPTED' })
    render(<CreatorRequestsPage />)

    await screen.findByText('Spring launch')
    await user.click(screen.getByRole('button', { name: 'Accept request' }))

    expect(respondToRequest).toHaveBeenCalledWith(1, 'ACCEPTED')
  })
})
