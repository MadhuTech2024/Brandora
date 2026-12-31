import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { NotificationsPage } from './NotificationsPage'
import { getNotificationPath } from '../utils/notificationNavigation'

const mocks = vi.hoisted(() => ({
  getNotifications: vi.fn(),
  markRead: vi.fn(),
  markAllRead: vi.fn(),
  adjustUnreadCount: vi.fn(),
  updateUnreadCount: vi.fn(),
  refreshUnreadCount: vi.fn(),
  user: { id: 10, role: 'ADVERTISER' },
  unreadCount: 2,
}))

vi.mock('../services/notificationService', () => ({
  notificationService: {
    getNotifications: mocks.getNotifications,
    markRead: mocks.markRead,
    markAllRead: mocks.markAllRead,
  },
}))

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({ user: mocks.user }),
}))

vi.mock('../hooks/useNotifications', () => ({
  useNotifications: () => ({
    unreadCount: mocks.unreadCount,
    adjustUnreadCount: mocks.adjustUnreadCount,
    updateUnreadCount: mocks.updateUnreadCount,
    refreshUnreadCount: mocks.refreshUnreadCount,
    error: '',
  }),
}))

const messageNotification = {
  id: 15,
  event_type: 'MESSAGE_RECEIVED',
  title: 'New message',
  description: 'You received a new message.',
  related_entity_type: 'conversation',
  related_entity_id: 53,
  read_at: null,
  created_at: '2026-12-14T10:00:00Z',
}

const applicationNotification = {
  id: 16,
  event_type: 'APPLICATION_SUBMITTED',
  title: 'Application submitted',
  description: 'A creator applied to your campaign.',
  related_entity_type: 'application',
  related_entity_id: 88,
  read_at: null,
  created_at: '2026-12-13T10:00:00Z',
}

const notificationPage = {
  count: 2,
  next: null,
  previous: null,
  results: [messageNotification, applicationNotification],
}

function renderPage() {
  return render(
    <MemoryRouter>
      <NotificationsPage />
    </MemoryRouter>,
  )
}

describe('NotificationsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.user = { id: 10, role: 'ADVERTISER' }
    mocks.unreadCount = 2
    mocks.getNotifications.mockResolvedValue(notificationPage)
    mocks.markRead.mockResolvedValue({
      ...messageNotification,
      read_at: '2026-12-14T11:00:00Z',
    })
    mocks.markAllRead.mockResolvedValue({ updated: 2 })
    mocks.refreshUnreadCount.mockResolvedValue(0)
  })

  it('renders notifications, unread status, and a valid message route', async () => {
    renderPage()

    expect(await screen.findByText('New message')).toBeInTheDocument()
    expect(screen.getByText('2 unread notifications')).toBeInTheDocument()
    expect(screen.getAllByText('Unread')).toHaveLength(3)
    expect(screen.getByRole('link', { name: 'Open New message' })).toHaveAttribute(
      'href',
      '/advertiser/messages/53',
    )
  })

  it('loads the unread filter and supports pagination parameters', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('New message')

    await user.click(screen.getByRole('button', { name: 'Unread' }))
    await waitFor(() => {
      expect(mocks.getNotifications).toHaveBeenLastCalledWith(
        { status: 'unread', page: 1, limit: 20 },
        expect.objectContaining({ signal: expect.any(AbortSignal) }),
      )
    })
  })

  it('loads the next notification page', async () => {
    const user = userEvent.setup()
    mocks.getNotifications
      .mockResolvedValueOnce({
        count: 21,
        next: 'http://example.test/notifications/?page=2',
        previous: null,
        results: [messageNotification],
      })
      .mockResolvedValueOnce({
        count: 21,
        next: null,
        previous: 'http://example.test/notifications/?page=1',
        results: [
          {
            ...applicationNotification,
            id: 21,
            title: 'Second page application',
          },
        ],
      })
    renderPage()
    await screen.findByText('New message')

    await user.click(screen.getByRole('button', { name: 'Next' }))

    expect(await screen.findByText('Second page application')).toBeInTheDocument()
    expect(mocks.getNotifications).toHaveBeenLastCalledWith(
      { status: 'all', page: 2, limit: 20 },
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    )
  })

  it('renders a loading skeleton and empty state', async () => {
    let resolveList
    mocks.getNotifications.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveList = resolve
        }),
    )
    const { rerender } = renderPage()
    expect(screen.getByRole('status', { name: 'Loading notifications' })).toBeInTheDocument()

    resolveList({ count: 0, next: null, previous: null, results: [] })
    expect(await screen.findByText('No notifications yet')).toBeInTheDocument()

    mocks.getNotifications.mockResolvedValue({
      count: 0,
      next: null,
      previous: null,
      results: [],
    })
    fireEvent.click(screen.getByRole('button', { name: 'Unread' }))
    expect(await screen.findByText("You're all caught up")).toBeInTheDocument()
    rerender(
      <MemoryRouter>
        <NotificationsPage />
      </MemoryRouter>,
    )
  })

  it('shows an error and retries the notification list request', async () => {
    mocks.getNotifications
      .mockRejectedValueOnce({
        response: { status: 503, data: { detail: 'Service unavailable.' } },
      })
      .mockResolvedValueOnce(notificationPage)
    const user = userEvent.setup()
    renderPage()

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The server could not complete the request.',
    )
    await user.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByText('New message')).toBeInTheDocument()
  })

  it('marks one notification as read and refreshes the unread count', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('New message')

    await user.click(screen.getAllByRole('button', { name: 'Mark as read' })[0])

    await waitFor(() => {
      expect(mocks.markRead).toHaveBeenCalledWith(15)
    })
    expect(mocks.adjustUnreadCount).toHaveBeenCalledWith(-1)
  })

  it('marks all notifications as read', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('New message')

    await user.click(screen.getByRole('button', { name: 'Mark all as read' }))

    await waitFor(() => {
      expect(mocks.markAllRead).toHaveBeenCalledOnce()
    })
    expect(mocks.updateUnreadCount).toHaveBeenCalledWith(0)
  })

  it('does not navigate when a related entity is missing or unsupported', async () => {
    mocks.getNotifications.mockResolvedValue({
      ...notificationPage,
      count: 1,
      results: [
        {
          ...messageNotification,
          related_entity_id: null,
        },
      ],
    })
    renderPage()

    expect(await screen.findByText('No destination available')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Open New message' })).not.toBeInTheDocument()
  })

  it('hides the previous account’s notifications immediately when accounts change', async () => {
    const user = userEvent.setup()
    const { rerender } = renderPage()
    expect(await screen.findByText('New message')).toBeInTheDocument()

    mocks.user = { id: 20, role: 'CREATOR' }
    mocks.getNotifications.mockResolvedValue({
      count: 1,
      next: null,
      previous: null,
      results: [
        {
          ...applicationNotification,
          title: 'Private creator notification',
        },
      ],
    })
    rerender(
      <MemoryRouter>
        <NotificationsPage />
      </MemoryRouter>,
    )

    expect(screen.queryByText('New message')).not.toBeInTheDocument()
    expect(await screen.findByText('Private creator notification')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'All' }))
  })

  it('maps supported application and collaboration events to role routes', () => {
    expect(
      getNotificationPath(applicationNotification, 'ADVERTISER'),
    ).toBe('/advertiser/applications')
    expect(
      getNotificationPath(
        {
          ...applicationNotification,
          event_type: 'APPLICATION_ACCEPTED',
        },
        'CREATOR',
      ),
    ).toBe('/creator/applications')
    expect(
      getNotificationPath(
        {
          ...applicationNotification,
          event_type: 'COLLABORATION_REQUESTED',
          related_entity_type: 'collaboration',
        },
        'CREATOR',
      ),
    ).toBe('/creator/requests')
    expect(
      getNotificationPath(
        {
          ...applicationNotification,
          event_type: 'COLLABORATION_ACCEPTED',
          related_entity_type: 'collaboration',
        },
        'ADVERTISER',
      ),
    ).toBe('/advertiser/requests')
  })
})
