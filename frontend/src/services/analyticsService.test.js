import { beforeEach, describe, expect, it, vi } from 'vitest'

import { analyticsService } from './analyticsService'

const api = vi.hoisted(() => ({
  get: vi.fn(),
}))

vi.mock('./api', () => ({ default: api }))

describe('analyticsService', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('fetches creator analytics with date filters', async () => {
    api.get.mockResolvedValue({ data: { total_collaborations: 3 } })
    await expect(
      analyticsService.creatorOverview({ period: '30d' }),
    ).resolves.toEqual({ total_collaborations: 3 })
    expect(api.get).toHaveBeenCalledWith(
      '/analytics/creator/overview/',
      {
        params: { period: '30d' },
      },
    )
  })

  it('fetches campaign and admin analytics', async () => {
    api.get.mockResolvedValue({ data: {} })
    await analyticsService.campaign(12)
    await analyticsService.adminOverview({ period: '7d' })
    expect(api.get).toHaveBeenNthCalledWith(
      1,
      '/analytics/campaigns/12/',
      { params: {} },
    )
    expect(api.get).toHaveBeenNthCalledWith(
      2,
      '/analytics/admin/overview/',
      { params: { period: '7d' } },
    )
  })
})
