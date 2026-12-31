import api, { setCsrfToken } from './api'
import { authTokenStore } from './authTokenStore'

let csrfPromise = null

async function ensureCsrfToken() {
  if (!csrfPromise) {
    const request = api
      .get('/auth/csrf/')
      .then((response) => {
        if (!response.data?.csrfToken) {
          throw new Error('The CSRF response did not contain a token.')
        }
        setCsrfToken(response.data.csrfToken)
      })
      .finally(() => {
        if (csrfPromise === request) csrfPromise = null
      })
    csrfPromise = request
  }
  await csrfPromise
}

export const authService = {
  async requestPasswordReset(email) {
    await ensureCsrfToken()
    return api.post('/auth/password-reset/request/', { email })
  },

  async confirmPasswordReset(details) {
    await ensureCsrfToken()
    return api.post('/auth/password-reset/confirm/', details)
  },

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
    let response
    try {
      response = await api.post('/auth/refresh/')
    } catch (error) {
      if (error.response?.status === 401) {
        authTokenStore.clear()
        return null
      }
      throw error
    }

    if (response.status === 204) {
      authTokenStore.clear()
      return null
    }
    if (!response.data?.access || !response.data?.user) {
      throw new Error('The refresh response did not contain a valid session.')
    }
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
      try {
        await api.post('/auth/logout/')
      } catch (error) {
        if (error.response?.status !== 401) throw error

        const session = await authService.refreshSession()
        if (session) await api.post('/auth/logout/')
      }
    } finally {
      authTokenStore.clear()
    }
  },
}
