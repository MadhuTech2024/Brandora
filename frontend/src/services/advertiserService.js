import api from './api'

function listData(response) {
  return response.data?.results ?? response.data ?? []
}

export const advertiserService = {
  async getDashboard() {
    const response = await api.get('/campaigns/summary/')
    return response.data
  },
  async getCampaigns(params = {}) {
    const response = await api.get('/campaigns/', { params })
    return response.data
  },
  async getCampaign(id) {
    const response = await api.get(`/campaigns/${id}/`)
    return response.data
  },
  async createCampaign(data) {
    const response = await api.post('/campaigns/', data)
    return response.data
  },
  async updateCampaign(id, data) {
    const response = await api.patch(`/campaigns/${id}/`, data)
    return response.data
  },
  async deleteCampaign(id) {
    await api.delete(`/campaigns/${id}/`)
  },
  async getCreators(params = {}) {
    const response = await api.get('/collaborations/creators/', { params })
    return response.data
  },
  async getCreator(id) {
    const response = await api.get(`/collaborations/creators/${id}/`)
    return response.data
  },
  async getSavedCreators(params = {}) {
    const response = await api.get('/collaborations/saved-creators/', { params })
    return response.data
  },
  async saveCreator(creatorId) {
    const response = await api.post('/collaborations/saved-creators/', {
      creator_id: creatorId,
    })
    return response.data
  },
  async removeSavedCreator(id) {
    await api.delete(`/collaborations/saved-creators/${id}/`)
  },
  async getCollaborationRequests(params = {}) {
    const response = await api.get('/collaborations/requests/', { params })
    return response.data
  },
  async createCollaborationRequest(data) {
    const response = await api.post('/collaborations/requests/', data)
    return response.data
  },
  async getDeliverables(params = {}) {
    const response = await api.get('/collaborations/deliverables/', { params })
    return response.data
  },
  async reviewDeliverable(id, data) {
    const response = await api.post(
      `/collaborations/deliverables/${id}/review/`,
      data,
    )
    return response.data
  },
  async getAdvertiserProfile() {
    const response = await api.get('/advertiser/profile/')
    return response.data
  },
  async updateAdvertiserProfile(data) {
    const response = await api.patch('/advertiser/profile/', data)
    return response.data
  },
  listData,
}
