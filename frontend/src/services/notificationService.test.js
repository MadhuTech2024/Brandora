import { beforeEach, describe, expect, it, vi } from 'vitest'

import { notificationService } from './notificationService'

const api = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
}))

vi.mock('./api', () => ({ default: api }))

describe('notificationService', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('fetches paginated notifications with caller filters and request config', async () => {
    const response = { data: { results: [] } }
    const config = { signal: new AbortController().signal }
    api.get.mockResolvedValue(response)

    await expect(
      notificationService.getNotifications(
        { status: 'unread', page: 2, limit: 20 },
        config,
      ),
    ).resolves.toBe(response.data)
    expect(api.get).toHaveBeenCalledWith('/notifications/', {
      ...config,
      params: { status: 'unread', page: 2, limit: 20 },
    })
  })

  it('calls the recipient-scoped unread and read endpoints', async () => {
    api.get.mockResolvedValue({ data: { unread_count: 4 } })
    api.post
      .mockResolvedValueOnce({ data: { id: 8, read_at: '2026-12-14T10:00:00Z' } })
      .mockResolvedValueOnce({ data: { updated: 3 } })

    await expect(notificationService.getUnreadCount()).resolves.toEqual({
      unread_count: 4,
    })
    await expect(notificationService.markRead(8)).resolves.toEqual({
      id: 8,
      read_at: '2026-12-14T10:00:00Z',
    })
    await expect(notificationService.markAllRead()).resolves.toEqual({ updated: 3 })

    expect(api.get).toHaveBeenCalledWith('/notifications/unread-count/', {})
    expect(api.post).toHaveBeenNthCalledWith(1, '/notifications/8/read/', {}, {})
    expect(api.post).toHaveBeenNthCalledWith(2, '/notifications/read-all/', {}, {})
  })
})
