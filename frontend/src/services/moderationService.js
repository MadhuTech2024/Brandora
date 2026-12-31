import api from './api'

export const moderationService = {
  async submitReport(payload) {
    const response = await api.post('/moderation/reports/', payload)
    return response.data
  },
  async getMyReports(config = {}) {
    const response = await api.get('/moderation/reports/mine/', config)
    return response.data
  },
  async getOverview(config = {}) {
    const response = await api.get('/moderation/admin/overview/', config)
    return response.data
  },
  async getReports(params = {}, config = {}) {
    const response = await api.get('/moderation/admin/reports/', { ...config, params })
    return response.data
  },
  async getReport(id, config = {}) {
    const response = await api.get(`/moderation/admin/reports/${id}/`, config)
    return response.data
  },
  async assignReport(id, payload) {
    const response = await api.post(`/moderation/admin/reports/${id}/assign/`, payload)
    return response.data
  },
  async resolveReport(id, payload) {
    const response = await api.post(`/moderation/admin/reports/${id}/resolve/`, payload)
    return response.data
  },
  async dismissReport(id, payload) {
    const response = await api.post(`/moderation/admin/reports/${id}/dismiss/`, payload)
    return response.data
  },
  async applyAction(payload) {
    const response = await api.post('/moderation/admin/actions/', payload)
    return response.data
  },
  async getAuditLogs(params = {}, config = {}) {
    const response = await api.get('/moderation/admin/audit-logs/', { ...config, params })
    return response.data
  },
  async getAppeals(params = {}, config = {}) {
    const response = await api.get('/moderation/admin/appeals/', { ...config, params })
    return response.data
  },
  async decideAppeal(id, payload) {
    const response = await api.post(`/moderation/admin/appeals/${id}/decide/`, payload)
    return response.data
  },
}
