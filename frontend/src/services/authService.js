import api from './api'
import { authTokenStore } from './authTokenStore'

let csrfPromise = null

function readCsrfToken() {
  return document.cookie
    .split('; ')
    .find((cookie) => cookie.startsWith('csrftoken='))
    ?.split('=')[1]
}

async function ensureCsrfToken() {
  if (readCsrfToken()) return
  try {
    csrfPromise ||= api.get('/auth/csrf/')
    await csrfPromise
  } finally {
    csrfPromise = null
  }
}

export const authService = {
  async login(credentials) {
    await ensureCsrfToken()
    const response = await api.post('/auth/login/', credentials)
    authTokenStore.set(response.data.access)
    return response.data
  },

  async register(details) {
    await ensureCsrfToken()
    const response = await api.post('/auth/register/', details)
    authTokenStore.set(response.data.access)
    return response.data
  },

  async refreshSession() {
    await ensureCsrfToken()
    const response = await api.post('/auth/refresh/')
    if (response.status === 204) return null
    authTokenStore.set(response.data.access)
    return response.data
  },

  async getCurrentUser() {
    const response = await api.get('/auth/me/')
    return response.data
  },

  async logout() {
    try {
      await ensureCsrfToken()
      await api.post('/auth/logout/')
    } finally {
      authTokenStore.clear()
    }
  },
}
