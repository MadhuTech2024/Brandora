import { beforeEach, describe, expect, it, vi } from 'vitest'

import api from './api'
import { connectionService } from './connectionService'

vi.mock('./api', () => ({
  default: {
    get: vi.fn(),
    patch: vi.fn(),
    post: vi.fn(),
    delete: vi.fn(),
  },
}))

describe('connectionService', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('updates profile visibility', async () => {
    api.patch.mockResolvedValue({ data: { visibility: 'PUBLIC' } })

    await expect(connectionService.updateVisibility('PUBLIC')).resolves.toEqual({
      visibility: 'PUBLIC',
    })
    expect(api.patch).toHaveBeenCalledWith('/auth/profile/visibility/', {
      visibility: 'PUBLIC',
    })
  })

  it('sends and accepts connection requests through dedicated endpoints', async () => {
    api.post.mockResolvedValueOnce({ data: { id: 7, status: 'PENDING' } })
    api.post.mockResolvedValueOnce({ data: { id: 7, status: 'ACCEPTED' } })

    await connectionService.sendRequest(12)
    await connectionService.acceptRequest(7)

    expect(api.post).toHaveBeenNthCalledWith(1, '/connections/requests/', {
      user_id: 12,
    })
    expect(api.post).toHaveBeenNthCalledWith(
      2,
      '/connections/requests/7/accept/',
    )
  })

  it('loads incoming and outgoing request lists', async () => {
    api.get.mockResolvedValue({ data: [] })

    await connectionService.getIncoming({ status: 'PENDING' })
    await connectionService.getOutgoing({ status: 'ACCEPTED' })

    expect(api.get).toHaveBeenNthCalledWith(1, '/connections/', {
      params: { status: 'PENDING', direction: 'incoming' },
    })
    expect(api.get).toHaveBeenNthCalledWith(2, '/connections/', {
      params: { status: 'ACCEPTED', direction: 'outgoing' },
    })
  })

  it('disconnects and loads public private-safe profiles', async () => {
    api.delete.mockResolvedValue({ data: null })
    api.get.mockResolvedValueOnce({ data: { is_private: true, id: 12 } })
    api.get.mockResolvedValueOnce({ data: { is_private: true, id: 15 } })

    await connectionService.disconnect(7)
    await expect(connectionService.getCreatorProfile(12)).resolves.toEqual({
      is_private: true,
      id: 12,
    })
    await expect(connectionService.getOrganizationProfile(15)).resolves.toEqual({
      is_private: true,
      id: 15,
    })

    expect(api.delete).toHaveBeenCalledWith('/connections/7/')
  })
})
