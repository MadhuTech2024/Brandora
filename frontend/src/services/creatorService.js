import api from './api'

function listData(response) {
  return response.data?.results ?? response.data ?? []
}

export const creatorService = {
  async getProfile() {
    const response = await api.get('/auth/creator/profile/')
    return response.data
  },
  async updateProfile(data) {
    const response = await api.patch('/auth/creator/profile/', data)
    return response.data
  },
  async getRequests(params = {}) {
    const response = await api.get('/collaborations/creator/requests/', { params })
    return response.data
  },
  async respondToRequest(id, decision) {
    const response = await api.post(
      `/collaborations/creator/requests/${id}/respond/`,
      { decision },
    )
    return response.data
  },
  async getDeliverables(params = {}) {
    const response = await api.get('/collaborations/creator/deliverables/', {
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
  async getPortfolio() {
    const response = await api.get('/collaborations/creator/portfolio/')
    return response.data
  },
  async createPortfolioItem(data) {
    const response = await api.post('/collaborations/creator/portfolio/', data)
    return response.data
  },
  async updatePortfolioItem(id, data) {
    const response = await api.patch(
      `/collaborations/creator/portfolio/${id}/`,
      data,
    )
    return response.data
  },
  async deletePortfolioItem(id) {
    await api.delete(`/collaborations/creator/portfolio/${id}/`)
  },
  listData,
}
