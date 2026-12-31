import api from './api'

function listData(response) {
  return response.data?.results ?? response.data ?? []
}

function toFormData(data) {
  const form = new FormData()
  Object.entries(data).forEach(([key, value]) => {
    if (value === undefined || value === null) return
    if (value instanceof File) {
      form.append(key, value)
    } else if (typeof value === 'boolean') {
      form.append(key, String(value))
    } else {
      form.append(key, value)
    }
  })
  return form
}

export const creatorService = {
  async uploadProfileImage(file) {
    const formData = new FormData()
    formData.append('profile_image', file)
    const response = await api.patch('/auth/creator/profile/image/', formData)
    return response.data
  },
  async getCampaigns(params = {}, config = {}) {
    const response = await api.get('/campaigns/discover/', { ...config, params })
    return response.data
  },
  async getCampaign(id, config = {}) {
    const response = await api.get(`/campaigns/discover/${id}/`, config)
    return response.data
  },
  async submitCampaignApplication(campaignId, data) {
    const response = await api.post(
      `/campaigns/${campaignId}/applications/`,
      data,
    )
    return response.data
  },
  async getMyApplications(params = {}, config = {}) {
    const response = await api.get('/campaigns/my-applications/', {
      ...config,
      params,
    })
    return response.data
  },
  async getMyApplication(id, config = {}) {
    const response = await api.get(`/campaigns/my-applications/${id}/`, config)
    return response.data
  },
  async withdrawCampaignApplication(id) {
    const response = await api.post(`/campaigns/my-applications/${id}/withdraw/`)
    return response.data
  },
  async getOrganizations(params = {}, config = {}) {
    const response = await api.get('/discovery/organizations/', { ...config, params })
    return response.data
  },
  async getProfile(config = {}) {
    const response = await api.get('/auth/creator/profile/', config)
    return response.data
  },
  async updateProfile(data) {
    const response = await api.patch('/auth/creator/profile/', data)
    return response.data
  },
  async getRequests(params = {}, config = {}) {
    const response = await api.get('/collaborations/creator/requests/', { ...config, params })
    return response.data
  },
  async respondToRequest(id, decision) {
    const response = await api.post(
      `/collaborations/creator/requests/${id}/respond/`,
      { decision },
    )
    return response.data
  },
  async getDeliverables(params = {}, config = {}) {
    const response = await api.get('/collaborations/creator/deliverables/', {
      ...config,
      params,
    })
    return response.data
  },
  async submitDeliverable(id, data) {
    const response = await api.patch(
      `/collaborations/creator/deliverables/${id}/`,
      data,
    )
    return response.data
  },
  async getPortfolio(params = {}, config = {}) {
    const response = await api.get('/collaborations/creator/portfolio/', {
      ...config,
      params,
    })
    return response.data
  },
  async createPortfolioItem(data) {
    const payload = data.media_file ? toFormData(data) : data
    const response = await api.post('/collaborations/creator/portfolio/', payload)
    return response.data
  },
  async updatePortfolioItem(id, data) {
    const payload = data.media_file ? toFormData(data) : data
    const response = await api.patch(
      `/collaborations/creator/portfolio/${id}/`,
      payload,
    )
    return response.data
  },
  async deletePortfolioItem(id) {
    await api.delete(`/collaborations/creator/portfolio/${id}/`)
  },
  listData,
}
