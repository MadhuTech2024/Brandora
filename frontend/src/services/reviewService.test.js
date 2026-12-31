import { beforeEach, describe, expect, it, vi } from 'vitest'

import { reviewService } from './reviewService'

const api = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
}))

vi.mock('./api', () => ({ default: api }))

describe('reviewService', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('submits a review and derives identity on the backend', async () => {
    api.post.mockResolvedValue({
      data: { visibility: 'pending', review: { id: 7 } },
    })
    const payload = {
      collaboration: 12,
      rating: 5,
      feedback: 'Excellent',
      dimensions: { communication: 5 },
    }

    await expect(reviewService.submit(payload)).resolves.toEqual({
      visibility: 'pending',
      review: { id: 7 },
    })
    expect(api.post).toHaveBeenCalledWith('/reviews/', payload)
  })

  it('fetches eligibility, lists, and public profile reputation', async () => {
    api.get.mockResolvedValue({ data: { count: 0, results: [] } })

    await reviewService.getEligibility()
    await reviewService.getSubmitted()
    await reviewService.getReceived()
    await reviewService.getProfileReviews(24)

    expect(api.get).toHaveBeenNthCalledWith(1, '/reviews/eligibility/', {})
    expect(api.get).toHaveBeenNthCalledWith(2, '/reviews/me/submitted/', {})
    expect(api.get).toHaveBeenNthCalledWith(3, '/reviews/me/received/', {})
    expect(api.get).toHaveBeenNthCalledWith(4, '/reviews/profiles/24/', {})
  })
})
