import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { AdvertiserPortfolioPage } from './AdvertiserPortfolioPage'

const resource = vi.hoisted(() => ({
  data: {
    count: 1,
    next: null,
    previous: null,
    results: [
      {
        id: 11,
        title: 'Approved campaign',
        description: 'A completed campaign showcase.',
        status: 'COMPLETED',
        is_published: false,
      },
    ],
  },
  isLoading: false,
  error: null,
  reload: vi.fn(),
}))

vi.mock('../../hooks/useAdvertiserResource', () => ({
  useAdvertiserResource: () => resource,
}))

vi.mock('../../services/advertiserService', () => ({
  advertiserService: {
    getCampaigns: vi.fn(),
    publishCampaignPortfolio: vi.fn().mockResolvedValue({ id: 11 }),
    unpublishCampaignPortfolio: vi.fn().mockResolvedValue({ id: 11 }),
    listData: () => resource.data.results,
  },
}))

describe('AdvertiserPortfolioPage', () => {
  it('renders completed campaign work and publish action', async () => {
    const user = userEvent.setup()
    render(<AdvertiserPortfolioPage />)

    expect(screen.getByText('Approved campaign')).toBeInTheDocument()
    expect(screen.getByText('Unpublished')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Publish showcase' }))
    expect(resource.reload).toHaveBeenCalled()
  })
})
