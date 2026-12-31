import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import App from '../../App'
import { connectionService } from '../../services/connectionService'
import { creatorService } from '../../services/creatorService'

const authState = vi.hoisted(() => ({
  current: {
    user: { id: 21, role: 'CREATOR', creator_display_name: 'Taylor Reed' },
    isAuthenticated: true,
    isLoading: false,
    sessionError: '',
    retrySession: vi.fn(),
    logout: vi.fn(),
  },
}))

vi.mock('../../hooks/useAuth', () => ({
  useAuth: () => authState.current,
}))

vi.mock('../../services/creatorService', () => ({
  creatorService: {
    getCampaigns: vi.fn(),
    getCampaign: vi.fn(),
    getMyApplications: vi.fn(),
    getPortfolio: vi.fn(),
    submitCampaignApplication: vi.fn(),
    listData: (response) => response.data?.results ?? response.data ?? [],
  },
}))

vi.mock('../../services/connectionService', () => ({
  connectionService: {
    sendRequest: vi.fn(),
    acceptRequest: vi.fn(),
    rejectRequest: vi.fn(),
    cancelRequest: vi.fn(),
  },
}))

const campaignWithConnection = (connectionStatus = {
  id: null,
  status: null,
  connected: false,
  direction: null,
}) => ({
  id: 8,
  title: 'Organic skincare launch',
  description: 'Promote a natural skincare collection.',
  objective: 'Build awareness',
  target_audience: 'Skincare enthusiasts',
  deliverable_requirements: 'One short video',
  platforms: ['Instagram'],
  category: 'Beauty',
  status: 'PUBLISHED',
  applications_open: true,
  budget: '2500.00',
  start_date: '2026-12-15',
  end_date: '2027-01-15',
  advertiser_id: 17,
  advertiser_name: 'Glow Naturals',
  advertiser_logo: '',
  advertiser_location: '',
  connection_status: connectionStatus,
})

function renderAppAt(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
}

describe('campaign discovery route and connection actions', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    authState.current = {
      user: { id: 21, role: 'CREATOR', creator_display_name: 'Taylor Reed' },
      isAuthenticated: true,
      isLoading: false,
      sessionError: '',
      retrySession: vi.fn(),
      logout: vi.fn(),
    }
    creatorService.getCampaign.mockResolvedValue(campaignWithConnection())
    creatorService.getMyApplications.mockResolvedValue({ results: [] })
    creatorService.getPortfolio.mockResolvedValue({ results: [] })
    creatorService.getCampaigns.mockResolvedValue({
      count: 1,
      next: null,
      previous: null,
      results: [campaignWithConnection()],
    })
    connectionService.sendRequest.mockResolvedValue({ id: 42, status: 'PENDING' })
    connectionService.acceptRequest.mockResolvedValue({ id: 55, status: 'ACCEPTED' })
    connectionService.rejectRequest.mockResolvedValue({ id: 55, status: 'REJECTED' })
    connectionService.cancelRequest.mockResolvedValue({ id: 42, status: 'CANCELLED' })
  })

  it('navigates from the marketplace to details and renders Creator navigation', async () => {
    renderAppAt('/creators')

    fireEvent.click(await screen.findByRole('link', { name: 'View campaign details' }))

    expect(await screen.findByRole('heading', { name: 'Organic skincare launch' })).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Creator navigation' })).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Primary navigation' })).not.toBeInTheDocument()
    expect(creatorService.getCampaign).toHaveBeenCalledWith(
      '8',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    )
  })

  it('supports direct detail URL refresh while preserving the Creator workspace layout', async () => {
    renderAppAt('/campaigns/8')

    expect(await screen.findByRole('heading', { name: 'Organic skincare launch' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Creator workspace' })).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Creator navigation' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Sign in' })).not.toBeInTheDocument()
  })

  it('submits one request and reflects the pending state returned by the API', async () => {
    let resolveRequest
    connectionService.sendRequest.mockReturnValue(new Promise((resolve) => {
      resolveRequest = resolve
    }))
    renderAppAt('/campaigns/8')

    const requestButton = await screen.findByRole('button', { name: 'Request' })
    fireEvent.click(requestButton)
    expect(screen.getByRole('button', { name: 'Requesting...' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Requesting...' }))
    expect(connectionService.sendRequest).toHaveBeenCalledTimes(1)
    expect(connectionService.sendRequest).toHaveBeenCalledWith(17)

    await act(async () => resolveRequest({ id: 42, status: 'PENDING' }))

    expect(await screen.findByRole('button', { name: 'Request pending' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Cancel request' })).toBeInTheDocument()
  })

  it('does not offer a duplicate request when an outgoing request is already pending', async () => {
    creatorService.getCampaign.mockResolvedValue(campaignWithConnection({
      id: 42,
      status: 'PENDING',
      connected: false,
      direction: 'OUTGOING',
    }))
    renderAppAt('/campaigns/8')

    expect(await screen.findByRole('button', { name: 'Request pending' })).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Request' })).not.toBeInTheDocument()
    expect(connectionService.sendRequest).not.toHaveBeenCalled()
  })

  it('cancels an outgoing pending request and makes the request action available again', async () => {
    creatorService.getCampaign.mockResolvedValue(campaignWithConnection({
      id: 42,
      status: 'PENDING',
      connected: false,
      direction: 'OUTGOING',
    }))
    renderAppAt('/campaigns/8')

    fireEvent.click(await screen.findByRole('button', { name: 'Cancel request' }))

    expect(await screen.findByRole('button', { name: 'Request again' })).toBeInTheDocument()
    expect(connectionService.cancelRequest).toHaveBeenCalledWith(42)
    expect(screen.getByText('Connection request cancelled.')).toBeInTheDocument()
  })

  it('accepts incoming requests and reflects the accepted API state', async () => {
    creatorService.getCampaign.mockResolvedValue(campaignWithConnection({
      id: 55,
      status: 'PENDING',
      connected: false,
      direction: 'INCOMING',
    }))
    connectionService.acceptRequest.mockResolvedValue({ id: 55, status: 'ACCEPTED' })
    renderAppAt('/campaigns/8')

    expect(await screen.findByText('Respond to request')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Accept request' }))

    expect(await screen.findByRole('button', { name: 'Connected' })).toBeDisabled()
    expect(connectionService.acceptRequest).toHaveBeenCalledWith(55)
  })

  it('allows another request after an incoming request is declined', async () => {
    creatorService.getCampaign.mockResolvedValue(campaignWithConnection({
      id: 55,
      status: 'PENDING',
      connected: false,
      direction: 'INCOMING',
    }))
    connectionService.rejectRequest.mockResolvedValue({ id: 55, status: 'REJECTED' })
    renderAppAt('/campaigns/8')

    fireEvent.click(await screen.findByRole('button', { name: 'Decline request' }))

    expect(await screen.findByText(/previous connection request was rejected/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Request again' })).toBeInTheDocument()
    expect(connectionService.rejectRequest).toHaveBeenCalledWith(55)
  })

  it('shows an error and leaves retry available when the request API fails', async () => {
    connectionService.sendRequest.mockRejectedValue({
      response: { status: 400, data: { detail: 'A pending connection request already exists.' } },
    })
    renderAppAt('/campaigns/8')

    fireEvent.click(await screen.findByRole('button', { name: 'Request' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'A pending connection request already exists.',
    )
    expect(screen.getByRole('button', { name: 'Request' })).toBeInTheDocument()
  })

  it('shows Connected for an accepted API state without allowing another request', async () => {
    creatorService.getCampaign.mockResolvedValue(campaignWithConnection({
      id: 61,
      status: 'ACCEPTED',
      connected: true,
      direction: 'OUTGOING',
    }))
    renderAppAt('/campaigns/8')

    expect(await screen.findByRole('button', { name: 'Connected' })).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Request' })).not.toBeInTheDocument()
    expect(connectionService.sendRequest).not.toHaveBeenCalled()
  })

  it('keeps anonymous visitors on the public layout and offers sign-in for the detail URL', async () => {
    authState.current = {
      user: null,
      isAuthenticated: false,
      isLoading: false,
      sessionError: '',
      retrySession: vi.fn(),
      logout: vi.fn(),
    }
    renderAppAt('/campaigns/8')

    expect(await screen.findByRole('navigation', { name: 'Primary navigation' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Sign in to connect with advertiser' })).toHaveAttribute(
      'href',
      '/login?next=%2Fcampaigns%2F8',
    )
    expect(screen.queryByRole('button', { name: 'Request' })).not.toBeInTheDocument()
  })

  it('does not fall back to public navigation when session restoration is unavailable', () => {
    authState.current = {
      user: null,
      isAuthenticated: false,
      isLoading: false,
      sessionError: 'The session service is unavailable.',
      retrySession: vi.fn(),
      logout: vi.fn(),
    }
    renderAppAt('/campaigns/8')

    expect(screen.getByRole('heading', { name: 'Your session could not be checked' })).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Primary navigation' })).not.toBeInTheDocument()
  })

  it('waits for session restoration before choosing a navigation layout', () => {
    authState.current = {
      user: null,
      isAuthenticated: false,
      isLoading: true,
      sessionError: '',
      retrySession: vi.fn(),
      logout: vi.fn(),
    }
    renderAppAt('/campaigns/8')

    expect(screen.getByText(/Restoring your session/)).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Primary navigation' })).not.toBeInTheDocument()
    expect(creatorService.getCampaign).not.toHaveBeenCalled()
  })
})
