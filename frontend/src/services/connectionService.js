import api from './api'

export const connectionService = {
  async getVisibility() {
    const response = await api.get('/auth/profile/visibility/')
    return response.data
  },
  async updateVisibility(visibility) {
    const response = await api.patch('/auth/profile/visibility/', { visibility })
    return response.data
  },
  async getStatus(userId, config = {}) {
    const response = await api.get(`/connections/status/${userId}/`, config)
    return response.data
  },
  async getConnections(params = {}, config = {}) {
    const response = await api.get('/connections/', { ...config, params })
    return response.data
  },
  async getIncoming(params = {}, config = {}) {
    const response = await api.get('/connections/', {
      ...config,
      params: { ...params, direction: 'incoming' },
    })
    return response.data
  },
  async getOutgoing(params = {}, config = {}) {
    const response = await api.get('/connections/', {
      ...config,
      params: { ...params, direction: 'outgoing' },
    })
    return response.data
  },
  async sendRequest(userId) {
    const response = await api.post('/connections/requests/', { user_id: userId })
    return response.data
  },
  async acceptRequest(id) {
    const response = await api.post(`/connections/requests/${id}/accept/`)
    return response.data
  },
  async rejectRequest(id) {
    const response = await api.post(`/connections/requests/${id}/reject/`)
    return response.data
  },
  async cancelRequest(id) {
    const response = await api.post(`/connections/requests/${id}/cancel/`)
    return response.data
  },
  async disconnect(id) {
    await api.delete(`/connections/${id}/`)
  },
  async getCreatorProfile(userId, config = {}) {
    const response = await api.get(
      `/connections/profiles/creator/${userId}/`,
      config,
    )
    return response.data
  },
  async getOrganizationProfile(userId, config = {}) {
    const response = await api.get(
      `/connections/profiles/organization/${userId}/`,
      config,
    )
    return response.data
  },
}
