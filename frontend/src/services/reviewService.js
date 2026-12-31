import api from './api'

export const reviewService = {
  async submit(payload) {
    const response = await api.post('/reviews/', payload)
    return response.data
  },
  async getEligibility(config = {}) {
    const response = await api.get('/reviews/eligibility/', config)
    return response.data
  },
  async getSubmitted(config = {}) {
    const response = await api.get('/reviews/me/submitted/', config)
    return response.data
  },
  async getReceived(config = {}) {
    const response = await api.get('/reviews/me/received/', config)
    return response.data
  },
  async getProfileReviews(profileId, config = {}) {
    const response = await api.get(`/reviews/profiles/${profileId}/`, config)
    return response.data
  },
}
