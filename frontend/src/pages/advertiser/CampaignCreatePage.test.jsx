import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { CampaignCreatePage } from './CampaignCreatePage'

const { createCampaign, uploadCampaignImage } = vi.hoisted(() => ({
  createCampaign: vi.fn(),
  uploadCampaignImage: vi.fn(),
}))

vi.mock('../../services/advertiserService', () => ({
  advertiserService: {
    createCampaign,
    uploadCampaignImage,
  },
}))

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/advertiser/campaigns/new']}>
      <Routes>
        <Route path="/advertiser/campaigns/new" element={<CampaignCreatePage />} />
        <Route path="/advertiser/campaigns/:campaignId" element={<p>Campaign detail</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('CampaignCreatePage', () => {
  beforeEach(() => {
    createCampaign.mockReset()
    uploadCampaignImage.mockReset()
  })

  it('shows required field validation', () => {
    renderPage()

    fireEvent.submit(screen.getByRole('button', { name: 'Create campaign' }).closest('form'))

    expect(screen.getByText('Enter a campaign title.')).toBeInTheDocument()
    expect(screen.getByText('Select at least one platform.')).toBeInTheDocument()
  })

  it('creates a campaign and navigates to its detail page', async () => {
    const user = userEvent.setup()
    createCampaign.mockResolvedValue({ id: 42 })
    renderPage()

    await user.type(screen.getByLabelText('Campaign title'), 'Spring launch')
    await user.type(screen.getByLabelText('Description'), 'Introduce a new product.')
    await user.type(screen.getByLabelText('Objective'), 'Build awareness')
    await user.type(screen.getByLabelText('Category'), 'Technology')
    await user.type(screen.getByLabelText('Target audience'), 'Professionals')
    await user.type(screen.getByLabelText('Campaign budget (USD)'), '5000')
    await user.type(screen.getByLabelText('Start date'), '2026-12-15')
    await user.type(screen.getByLabelText('End date'), '2027-01-15')
    await user.click(screen.getByRole('button', { name: 'Instagram' }))
    await user.click(screen.getByRole('button', { name: 'Create campaign' }))

    expect(createCampaign).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Spring launch',
        budget: 5000,
        platforms: ['Instagram'],
        max_creators: null,
      }),
    )
    expect(await screen.findByText('Campaign detail')).toBeInTheDocument()
  }, 30000)
})
