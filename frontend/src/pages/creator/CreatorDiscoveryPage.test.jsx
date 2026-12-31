import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { CreatorDiscoveryPage } from './CreatorDiscoveryPage'

const resource = vi.hoisted(() => ({
  data: {
    count: 1,
    next: null,
    previous: null,
    results: [
      {
        id: 42,
        name: 'Northstar Labs',
        logo: '',
        description: 'A technology organization.',
        industry: 'Technology',
        categories: ['Software'],
        location: 'Hyderabad',
        website: 'https://example.com',
        published_campaign_count: 2,
        connection_status: { status: null, connected: false, direction: null },
      },
    ],
  },
  isLoading: false,
  error: null,
  reload: vi.fn(),
}))

vi.mock('../../hooks/useCreatorResource', () => ({
  useCreatorResource: () => resource,
}))

vi.mock('../../services/creatorService', () => ({
  creatorService: {
    getOrganizations: vi.fn(),
    listData: () => resource.data.results,
  },
}))

vi.mock('../../services/connectionService', () => ({
  connectionService: {
    sendRequest: vi.fn().mockResolvedValue({ id: 1, status: 'PENDING' }),
    cancelRequest: vi.fn().mockResolvedValue({ id: 1, status: 'CANCELLED' }),
  },
}))

describe('CreatorDiscoveryPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders live organization data and sends a connection request', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter>
        <CreatorDiscoveryPage />
      </MemoryRouter>,
    )

    expect(screen.getByText('Northstar Labs')).toBeInTheDocument()
    expect(screen.getByText(/2 published campaigns/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Send connection request' }))
    expect(resource.reload).toHaveBeenCalled()
  })

  it('supports organization search and filter controls', () => {
    render(
      <MemoryRouter>
        <CreatorDiscoveryPage />
      </MemoryRouter>,
    )

    expect(screen.getByRole('textbox', { name: 'Search organizations' })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Filter by industry' })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Filter by location' })).toBeInTheDocument()
  })
})
