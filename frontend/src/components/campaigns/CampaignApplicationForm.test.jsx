import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { CampaignApplicationForm } from './CampaignApplicationForm'

const { getPortfolio, submitCampaignApplication } = vi.hoisted(() => ({
  getPortfolio: vi.fn(),
  submitCampaignApplication: vi.fn(),
}))

vi.mock('../../services/creatorService', () => ({
  creatorService: {
    getPortfolio,
    submitCampaignApplication,
    listData: (response) => response.data?.results ?? response.data ?? [],
  },
}))

describe('CampaignApplicationForm', () => {
  beforeEach(() => {
    getPortfolio.mockReset()
    submitCampaignApplication.mockReset()
    getPortfolio.mockResolvedValue({
      results: [
        { id: 8, title: 'Public reel', category: 'Video', is_published: true, is_private: false },
        { id: 9, title: 'Private draft', category: 'Video', is_published: false, is_private: false },
        { id: 10, title: 'Private work', category: 'Video', is_published: true, is_private: true },
      ],
    })
  })

  it('submits the proposal and only selected public portfolio references', async () => {
    const user = userEvent.setup()
    const onSubmitted = vi.fn()
    submitCampaignApplication.mockResolvedValue({ id: 22 })
    render(<CampaignApplicationForm campaignId={8} onSubmitted={onSubmitted} />)

    await user.type(
      screen.getByLabelText('Proposal'),
      'I can create an authentic product video.',
    )
    await user.type(screen.getByLabelText(/Proposed compensation/), '725.50')
    await user.click(screen.getByRole('checkbox', { name: /Public reel/ }))
    await user.click(screen.getByRole('button', { name: 'Submit application' }))

    await waitFor(() => {
      expect(submitCampaignApplication).toHaveBeenCalledWith(8, {
        proposal_message: 'I can create an authentic product video.',
        proposed_compensation: '725.50',
        portfolio_item_ids: [8],
      })
    })
    expect(onSubmitted).toHaveBeenCalledTimes(1)
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Your application was submitted.',
    )
    expect(screen.queryByText('Private draft')).not.toBeInTheDocument()
    expect(screen.queryByText('Private work')).not.toBeInTheDocument()
  })

  it('rejects whitespace-only proposals without calling the API', async () => {
    render(<CampaignApplicationForm campaignId={8} />)

    fireEvent.change(await screen.findByLabelText('Proposal'), {
      target: { value: '    ' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Submit application' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Enter a proposal message.',
    )
    expect(submitCampaignApplication).not.toHaveBeenCalled()
  })

  it('preserves API errors and permits retry', async () => {
    const user = userEvent.setup()
    submitCampaignApplication
      .mockRejectedValueOnce({
        response: { status: 409, data: { detail: 'The campaign application deadline has passed.' } },
      })
      .mockResolvedValueOnce({ id: 22 })
    render(<CampaignApplicationForm campaignId={8} />)
    await user.type(screen.getByLabelText('Proposal'), 'A useful proposal.')
    await user.click(await screen.findByRole('button', { name: 'Submit application' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The campaign application deadline has passed.',
    )
    await user.click(screen.getByRole('button', { name: 'Submit application' }))
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Your application was submitted.',
    )
  })
})
