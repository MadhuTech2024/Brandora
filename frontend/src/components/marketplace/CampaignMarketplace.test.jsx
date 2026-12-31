import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { CampaignMarketplace } from './CampaignMarketplace'
import { creatorService } from '../../services/creatorService'

vi.mock('../../services/creatorService', () => ({
  creatorService: {
    getCampaigns: vi.fn(),
    listData: (response) => response.data?.results ?? response.data ?? [],
  },
}))

function renderMarketplace() {
  return render(
    <MemoryRouter>
      <CampaignMarketplace />
    </MemoryRouter>,
  )
}

describe('CampaignMarketplace', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    creatorService.getCampaigns.mockResolvedValue({
      count: 0,
      next: null,
      previous: null,
      results: [],
    })
  })

  it('shows loading and empty states', async () => {
    let resolveRequest
    creatorService.getCampaigns.mockReturnValue(new Promise((resolve) => {
      resolveRequest = resolve
    }))

    renderMarketplace()
    expect(screen.getByLabelText('Loading')).toBeInTheDocument()

    resolveRequest({ count: 0, next: null, previous: null, results: [] })
    expect(await screen.findByText('No published campaigns found')).toBeInTheDocument()
  })

  it('shows a recoverable error state', async () => {
    creatorService.getCampaigns.mockRejectedValue(new Error('Unavailable'))

    renderMarketplace()

    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  it('sends search and category filters to the discovery API', async () => {
    renderMarketplace()

    fireEvent.change(screen.getByRole('searchbox', { name: 'Search campaigns' }), {
      target: { value: 'Organic' },
    })
    fireEvent.change(screen.getByRole('textbox', { name: 'Filter by category' }), {
      target: { value: 'Beauty' },
    })

    await waitFor(() => {
      expect(creatorService.getCampaigns).toHaveBeenLastCalledWith(
        expect.objectContaining({ search: 'Organic', category: 'Beauty' }),
        expect.objectContaining({ signal: expect.any(AbortSignal) }),
      )
    })
  })
})
