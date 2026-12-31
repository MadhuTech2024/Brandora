import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { CreatorApplicationsPage } from './CreatorApplicationsPage'

const { getMyApplications, withdrawCampaignApplication } = vi.hoisted(() => ({
  getMyApplications: vi.fn(),
  withdrawCampaignApplication: vi.fn(),
}))

vi.mock('../../services/creatorService', () => ({
  creatorService: {
    getMyApplications,
    withdrawCampaignApplication,
    listData: (response) => response.data?.results ?? response.data ?? [],
  },
}))

const pendingApplication = {
  id: 12,
  campaign_id: 8,
  campaign_title: 'Spring launch',
  advertiser_name: 'Northstar',
  proposal_message: 'I can create a launch video.',
  proposed_compensation: '725.50',
  status: 'PENDING',
  created_at: '2026-12-10T10:00:00Z',
  history: [{ new_status: 'PENDING', created_at: '2026-12-10T10:00:00Z' }],
}

describe('CreatorApplicationsPage', () => {
  beforeEach(() => {
    getMyApplications.mockReset()
    withdrawCampaignApplication.mockReset()
  })

  it('shows application tracking and withdraws a pending application', async () => {
    const user = userEvent.setup()
    getMyApplications
      .mockResolvedValueOnce({ results: [pendingApplication], count: 1 })
      .mockResolvedValueOnce({
        results: [{ ...pendingApplication, status: 'WITHDRAWN' }],
        count: 1,
      })
    withdrawCampaignApplication.mockResolvedValue({
      ...pendingApplication,
      status: 'WITHDRAWN',
    })
    render(
      <MemoryRouter>
        <CreatorApplicationsPage />
      </MemoryRouter>,
    )

    expect(await screen.findByText('Spring launch')).toBeInTheDocument()
    expect(screen.getByText(/Proposed compensation:.*725\.50/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Withdraw application' }))

    await waitFor(() => {
      expect(withdrawCampaignApplication).toHaveBeenCalledWith(12)
    })
    expect(await screen.findAllByText('Withdrawn')).toHaveLength(2)
    expect(screen.queryByRole('button', { name: 'Withdraw application' })).not.toBeInTheDocument()
  })

  it('shows agreed compensation and collaboration navigation for accepted applications', async () => {
    getMyApplications.mockResolvedValue({
      results: [
        {
          ...pendingApplication,
          status: 'ACCEPTED',
          resulting_collaboration_id: 45,
        },
      ],
      count: 1,
    })
    render(
      <MemoryRouter>
        <CreatorApplicationsPage />
      </MemoryRouter>,
    )

    expect(await screen.findByText(/Agreed compensation:/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open collaboration' })).toHaveAttribute(
      'href',
      '/creator/collaborations',
    )
    expect(screen.queryByRole('button', { name: 'Withdraw application' })).not.toBeInTheDocument()
  })

  it('shows a service error without pretending withdrawal succeeded', async () => {
    getMyApplications.mockResolvedValue({ results: [pendingApplication], count: 1 })
    withdrawCampaignApplication.mockRejectedValue({
      response: { status: 409, data: { detail: 'Only pending applications can be withdrawn.' } },
    })
    render(
      <MemoryRouter>
        <CreatorApplicationsPage />
      </MemoryRouter>,
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Withdraw application' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Only pending applications can be withdrawn.',
    )
    expect(screen.getByRole('button', { name: 'Withdraw application' })).toBeInTheDocument()
  })
})
