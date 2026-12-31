import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { CampaignDetailPage } from './CampaignDetailPage'

const { cancelCampaign, getCampaign, updateCampaign } = vi.hoisted(() => ({
  cancelCampaign: vi.fn(),
  getCampaign: vi.fn(),
  updateCampaign: vi.fn(),
}))

vi.mock('../../services/advertiserService', () => ({
  advertiserService: {
    cancelCampaign,
    getCampaign,
    updateCampaign,
  },
}))

const activeCampaign = {
  id: 12,
  title: 'Spring launch',
  description: 'Introduce a new product.',
  objective: 'Build awareness',
  category: 'Technology',
  target_audience: 'Professionals',
  platforms: ['YouTube'],
  budget: '5000.00',
  start_date: '2026-12-15',
  end_date: '2027-01-15',
  deliverable_requirements: '',
  status: 'PUBLISHED',
  collaboration_count: 2,
  active_creator_count: 2,
  max_creators: null,
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/advertiser/campaigns/12']}>
      <Routes>
        <Route path="/advertiser/campaigns/:campaignId" element={<CampaignDetailPage />} />
        <Route path="/advertiser/campaigns" element={<p>Campaign list</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('CampaignDetailPage cancellation', () => {
  beforeEach(() => {
    getCampaign.mockReset()
    cancelCampaign.mockReset()
  })

  it('cancels without deleting history and refreshes the campaign', async () => {
    const user = userEvent.setup()
    getCampaign
      .mockResolvedValueOnce(activeCampaign)
      .mockResolvedValueOnce({ ...activeCampaign, status: 'CANCELLED' })
    cancelCampaign.mockResolvedValue({ ...activeCampaign, status: 'CANCELLED' })
    renderPage()

    await screen.findByText('Spring launch')
    await user.click(screen.getByRole('button', { name: 'Cancel campaign' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText(/Existing collaboration and deliverable history stays on record/)).toBeInTheDocument()
    expect(within(dialog).queryByText(/removes the campaign/i)).not.toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Cancel campaign' }))

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Campaign cancelled. Existing collaborations and deliverables are preserved.',
    )
    expect(cancelCampaign).toHaveBeenCalledWith('12')
    expect(getCampaign).toHaveBeenCalledTimes(2)
    expect(screen.getByText('Cancelled')).toBeInTheDocument()
  })

  it('shows a conflict returned by the cancellation endpoint', async () => {
    const user = userEvent.setup()
    getCampaign.mockResolvedValue(activeCampaign)
    cancelCampaign.mockRejectedValue({
      response: {
        status: 409,
        data: { detail: 'This campaign cannot be cancelled in its current state.' },
      },
    })
    renderPage()

    await screen.findByText('Spring launch')
    await user.click(screen.getByRole('button', { name: 'Cancel campaign' }))
    const dialog = screen.getByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Cancel campaign' }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'This campaign cannot be cancelled in its current state.',
    )
    expect(getCampaign).toHaveBeenCalledTimes(1)
  })

  it('publishes a draft campaign and edits campaign details', async () => {
    const user = userEvent.setup()
    const draftCampaign = { ...activeCampaign, status: 'DRAFT' }
    const publishedCampaign = { ...activeCampaign, status: 'PUBLISHED' }
    getCampaign
      .mockResolvedValueOnce(draftCampaign)
      .mockResolvedValueOnce(publishedCampaign)
      .mockResolvedValueOnce({ ...publishedCampaign, title: 'Summer launch' })
    updateCampaign
      .mockResolvedValueOnce(publishedCampaign)
      .mockResolvedValueOnce({ ...publishedCampaign, title: 'Summer launch' })

    renderPage()

    await screen.findByText('Spring launch')
    await user.click(screen.getByRole('button', { name: 'Publish campaign' }))
    expect(updateCampaign).toHaveBeenCalledWith('12', { status: 'PUBLISHED' })
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Campaign published and now visible in creator discovery.',
    )

    await user.click(screen.getByRole('button', { name: 'Edit campaign' }))
    const titleInput = await screen.findByLabelText('Campaign title')
    await user.clear(titleInput)
    await user.type(titleInput, 'Summer launch')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(updateCampaign).toHaveBeenLastCalledWith(
      '12',
      expect.objectContaining({ title: 'Summer launch' }),
    )
    expect(await screen.findByText('Summer launch')).toBeInTheDocument()
  })
})
