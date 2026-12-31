import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { AdvertiserApplicationsPage } from './AdvertiserApplicationsPage'

const {
  getCampaigns,
  getManagedApplications,
  acceptCampaignApplication,
  rejectCampaignApplication,
} = vi.hoisted(() => ({
  getCampaigns: vi.fn(),
  getManagedApplications: vi.fn(),
  acceptCampaignApplication: vi.fn(),
  rejectCampaignApplication: vi.fn(),
}))

vi.mock('../../services/advertiserService', () => ({
  advertiserService: {
    getCampaigns,
    getManagedApplications,
    acceptCampaignApplication,
    rejectCampaignApplication,
    listData: (response) => response.data?.results ?? response.data ?? [],
  },
}))

const pendingApplication = {
  id: 14,
  campaign_id: 8,
  campaign_title: 'Spring launch',
  creator_name: 'Taylor Reed',
  proposal_message: 'I can create a launch video.',
  proposed_compensation: '725.50',
  status: 'PENDING',
  created_at: '2026-12-10T10:00:00Z',
  max_creators: 2,
  active_creator_count: 1,
  remaining_slots: 1,
  portfolio_references: [],
}

function renderPage(path = '/advertiser/applications') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/advertiser/applications" element={<AdvertiserApplicationsPage />} />
        <Route path="/advertiser/requests" element={<p>Collaboration workflow</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('AdvertiserApplicationsPage', () => {
  beforeEach(() => {
    getCampaigns.mockReset()
    getManagedApplications.mockReset()
    acceptCampaignApplication.mockReset()
    rejectCampaignApplication.mockReset()
    getCampaigns.mockResolvedValue({
      results: [{ id: 8, title: 'Spring launch' }],
    })
    getManagedApplications.mockResolvedValue({
      results: [pendingApplication],
      count: 1,
      next: null,
      previous: null,
    })
  })

  it('requires confirmation and accepts an application into the collaboration workflow', async () => {
    const user = userEvent.setup()
    acceptCampaignApplication.mockResolvedValue({
      ...pendingApplication,
      status: 'ACCEPTED',
      resulting_collaboration_id: 51,
    })
    renderPage()

    await screen.findByText(/Taylor Reed/)
    expect(screen.getByText(/Capacity: 1 of 2/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Accept application' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText(/creates one collaboration/)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Confirm acceptance' }))

    expect(acceptCampaignApplication).toHaveBeenCalledWith(14)
    expect(await screen.findByText('Application accepted and collaboration created.')).toHaveTextContent(
      'Application accepted and collaboration created.',
    )
  })

  it('requires confirmation and preserves an optional rejection reason', async () => {
    const user = userEvent.setup()
    rejectCampaignApplication.mockResolvedValue({
      ...pendingApplication,
      status: 'REJECTED',
    })
    renderPage()

    await screen.findByText(/Taylor Reed/)
    await user.click(screen.getByRole('button', { name: 'Reject application' }))
    const dialog = screen.getByRole('dialog')
    await user.type(
      within(dialog).getByLabelText('Optional note for the creator'),
      'The proposal does not match the brief.',
    )
    await user.click(within(dialog).getByRole('button', { name: 'Confirm rejection' }))

    expect(rejectCampaignApplication).toHaveBeenCalledWith(
      14,
      'The proposal does not match the brief.',
    )
    expect(await screen.findByText('Application rejected.')).toBeInTheDocument()
  })

  it('shows capacity conflicts in the confirmation dialog', async () => {
    const user = userEvent.setup()
    acceptCampaignApplication.mockRejectedValue({
      response: { status: 409, data: { detail: 'This campaign has no remaining creator capacity.' } },
    })
    renderPage()

    await screen.findByText(/Taylor Reed/)
    await user.click(screen.getByRole('button', { name: 'Accept application' }))
    const dialog = screen.getByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Confirm acceptance' }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'This campaign has no remaining creator capacity.',
    )
  })
})
