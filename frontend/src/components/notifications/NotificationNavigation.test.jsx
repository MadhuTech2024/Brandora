import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { AdvertiserSidebar } from '../advertiser/AdvertiserSidebar'
import { CreatorSidebar } from '../creator/CreatorSidebar'

const mocks = vi.hoisted(() => ({ unreadCount: 0 }))

vi.mock('../../hooks/useNotifications', () => ({
  useOptionalNotifications: () => ({ unreadCount: mocks.unreadCount }),
}))

describe('notification navigation badges', () => {
  beforeEach(() => {
    mocks.unreadCount = 0
  })

  it.each([
    ['creator', CreatorSidebar],
    ['advertiser', AdvertiserSidebar],
  ])('shows the accessible unread count in the %s navigation', (_role, Sidebar) => {
    mocks.unreadCount = 120
    render(
      <MemoryRouter>
        <Sidebar />
      </MemoryRouter>,
    )

    expect(
      screen.getByRole('link', { name: 'Notifications, 99+ unread' }),
    ).toHaveAttribute('href', '/notifications')
    expect(screen.getAllByText('99+')).toHaveLength(1)
  })

  it('hides the badge when there are no unread notifications', () => {
    render(
      <MemoryRouter>
        <CreatorSidebar />
      </MemoryRouter>,
    )

    expect(screen.getByRole('link', { name: 'Notifications' })).toBeInTheDocument()
    expect(screen.queryByText('0')).not.toBeInTheDocument()
  })
})
