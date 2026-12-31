import api from './api'

export const notificationService = {
  async getNotifications(params = {}, config = {}) {
    const response = await api.get('/notifications/', { ...config, params })
    return response.data
  },

  async getUnreadCount(config = {}) {
    const response = await api.get('/notifications/unread-count/', config)
    return response.data
  },

  async markRead(notificationId, config = {}) {
    const response = await api.post(
      `/notifications/${notificationId}/read/`,
      {},
      config,
    )
    return response.data
  },

  async markAllRead(config = {}) {
    const response = await api.post('/notifications/read-all/', {}, config)
    return response.data
  },
}
