import api from './api'

export const messagingService = {
  async getConversations(params = {}, config = {}) {
    const response = await api.get('/messaging/conversations/', {
      ...config,
      params,
    })
    return response.data
  },

  async getConversation(conversationId, config = {}) {
    const response = await api.get(
      `/messaging/conversations/${conversationId}/`,
      config,
    )
    return response.data
  },

  async createConversation(payload) {
    const response = await api.post('/messaging/conversations/', payload)
    return response.data
  },

  async getMessages(conversationId, params = {}, config = {}) {
    const response = await api.get(
      `/messaging/conversations/${conversationId}/messages/`,
      {
        ...config,
        params,
      },
    )
    return response.data
  },

  async sendMessage(conversationId, body, clientMessageId) {
    const response = await api.post(
      `/messaging/conversations/${conversationId}/messages/`,
      {
        body,
        client_message_id: clientMessageId,
      },
    )
    return response.data
  },

  async markRead(conversationId, messageId) {
    const response = await api.post(
      `/messaging/conversations/${conversationId}/read/`,
      { message_id: messageId },
    )
    return response.data
  },

  async uploadAttachment(conversationId, file, clientMessageId, body = '') {
    const form = new FormData()
    form.append('file', file)
    form.append('client_message_id', clientMessageId)
    if (body) form.append('body', body)
    const response = await api.post(
      `/messaging/conversations/${conversationId}/attachments/`,
      form,
      { headers: { 'Content-Type': 'multipart/form-data' } },
    )
    return response.data
  },

  async uploadVoice(conversationId, file, clientMessageId, durationSeconds, onUploadProgress) {
    const form = new FormData()
    form.append('file', file)
    form.append('client_message_id', clientMessageId)
    form.append('duration_seconds', String(durationSeconds))
    const response = await api.post(
      `/messaging/conversations/${conversationId}/voice/`,
      form,
      {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress,
      },
    )
    return response.data
  },

  async fetchAttachment(conversationId, attachmentId) {
    const response = await api.get(
      `/messaging/conversations/${conversationId}/attachments/${attachmentId}/`,
      { responseType: 'blob' },
    )
    return response.data
  },
}
