import api from './api'

export const paymentService = {
  async getEarningsSummary(config = {}) {
    const response = await api.get('/payments/earnings/summary/', config)
    return response.data
  },
  async getEarnings(params = {}, config = {}) {
    const response = await api.get('/payments/earnings/', { ...config, params })
    return response.data
  },
  async getEarning(id, config = {}) {
    const response = await api.get(`/payments/earnings/${id}/`, config)
    return response.data
  },
  async getOrganizationPayments(params = {}, config = {}) {
    const response = await api.get('/payments/organization/', { ...config, params })
    return response.data
  },
  async initiatePayment(payload) {
    const response = await api.post('/payments/organization/initiate/', payload)
    return response.data
  },
  async getPayouts(params = {}, config = {}) {
    const response = await api.get('/payments/payouts/', { ...config, params })
    return response.data
  },
  async requestPayout(payload) {
    const response = await api.post('/payments/payouts/request/', payload)
    return response.data
  },
  async getPayout(id, config = {}) {
    const response = await api.get(`/payments/payouts/${id}/`, config)
    return response.data
  },
  async getRefunds(params = {}, config = {}) {
    const response = await api.get('/payments/refunds/', { ...config, params })
    return response.data
  },
  async requestRefund(payload) {
    const response = await api.post('/payments/refunds/', payload)
    return response.data
  },
}
