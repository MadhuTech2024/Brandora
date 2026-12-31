import { beforeEach, describe, expect, it, vi } from 'vitest'

import { moderationService } from './moderationService'

const api = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
}))

vi.mock('./api', () => ({ default: api }))

describe('moderationService', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('submits reports and loads mine/admin lists', async () => {
    api.post.mockResolvedValue({ data: { id: 4, status: 'PENDING' } })
    api.get.mockResolvedValue({ data: { results: [] } })

    await expect(moderationService.submitReport({
      target_type: 'CAMPAIGN',
      target_id: 12,
      category: 'SPAM',
    })).resolves.toEqual({ id: 4, status: 'PENDING' })
    await moderationService.getReports({ status: 'PENDING' })
    await moderationService.getMyReports()

    expect(api.get).toHaveBeenNthCalledWith(
      1,
      '/moderation/admin/reports/',
      expect.objectContaining({ params: { status: 'PENDING' } }),
    )
  })

  it('posts required action and resolution reasons', async () => {
    api.post.mockResolvedValue({ data: { id: 8 } })
    await moderationService.applyAction({
      action_type: 'HIDE_REVIEW',
      target_type: 'REVIEW',
      target_id: 3,
      reason: 'Policy violation',
    })
    await moderationService.resolveReport(8, {
      reason: 'Confirmed',
      notes: 'Internal',
    })

    expect(api.post).toHaveBeenNthCalledWith(
      1,
      '/moderation/admin/actions/',
      {
        action_type: 'HIDE_REVIEW',
        target_type: 'REVIEW',
        target_id: 3,
        reason: 'Policy violation',
      },
    )
  })
})
