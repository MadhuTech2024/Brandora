import api from './api'

function listData(response) {
  return response.data?.results ?? response.data ?? []
}

export const advertiserService = {
  async uploadCampaignImage(campaignId, file) {
    const formData = new FormData()
    formData.append('media_file', file)
    const response = await api.post(
      `/campaigns/${campaignId}/product_images/`,
      formData,
    )
    return response.data
  },
  async uploadAdvertiserLogo(file) {
    const formData = new FormData()
    formData.append('logo_file', file)
    const response = await api.patch('/advertiser/profile/logo/', formData)
    return response.data
  },
  async getDashboard(config = {}) {
    const response = await api.get('/campaigns/summary/', config)
    return response.data
  },
  async getCampaigns(params = {}, config = {}) {
    const response = await api.get('/campaigns/', { ...config, params })
    return response.data
  },
  async getCampaign(id, config = {}) {
    const response = await api.get(`/campaigns/${id}/`, config)
    return response.data
  },
  async getManagedApplications(params = {}, config = {}) {
    const response = await api.get('/campaigns/managed-applications/', {
      ...config,
      params,
    })
    return response.data
  },
  async getManagedApplication(id, config = {}) {
    const response = await api.get(`/campaigns/managed-applications/${id}/`, config)
    return response.data
  },
  async acceptCampaignApplication(id) {
    const response = await api.post(
      `/campaigns/managed-applications/${id}/accept/`,
    )
    return response.data
  },
  async rejectCampaignApplication(id, reason = '') {
    const response = await api.post(
      `/campaigns/managed-applications/${id}/reject/`,
      { reason },
    )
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
  async cancelCampaign(id) {
    const response = await api.post(`/campaigns/${id}/cancel/`)
    return response.data
  },
  async publishCampaignPortfolio(id) {
    const response = await api.post(`/campaigns/${id}/publish_portfolio/`)
    return response.data
  },
  async unpublishCampaignPortfolio(id) {
    const response = await api.post(`/campaigns/${id}/unpublish_portfolio/`)
    return response.data
  },
  async getCreators(params = {}, config = {}) {
    const response = await api.get('/discovery/creators/', { ...config, params })
    return response.data
  },
  async getCreator(id, config = {}) {
    const response = await api.get(`/collaborations/creators/${id}/`, config)
    return response.data
  },
  async getSavedCreators(params = {}, config = {}) {
    const response = await api.get('/collaborations/saved-creators/', { ...config, params })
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
  async getCollaborationRequests(params = {}, config = {}) {
    const response = await api.get('/collaborations/requests/', { ...config, params })
    return response.data
  },
  async createCollaborationRequest(data) {
    const response = await api.post('/collaborations/requests/', data)
    return response.data
  },
  async getDeliverables(params = {}, config = {}) {
    const response = await api.get('/collaborations/deliverables/', { ...config, params })
    return response.data
  },
  async reviewDeliverable(id, data) {
    const response = await api.post(
      `/collaborations/deliverables/${id}/review/`,
      data,
    )
    return response.data
  },
  async getAdvertiserProfile(config = {}) {
    const response = await api.get('/advertiser/profile/', config)
    return response.data
  },
  async updateAdvertiserProfile(data) {
    const response = await api.patch('/advertiser/profile/', data)
    return response.data
  },
  listData,
}
