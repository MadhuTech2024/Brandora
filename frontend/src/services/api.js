import axios from 'axios'

import { authTokenStore } from './authTokenStore'

export function normalizeApiBaseUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim().replace(/\/+$/, '')
  if (!trimmed) return ''
  return trimmed.endsWith('/api') ? trimmed : `${trimmed}/api`
}

const apiBaseUrl = normalizeApiBaseUrl(import.meta.env.VITE_API_BASE_URL)

if (import.meta.env.PROD && !apiBaseUrl) {
  throw new Error('VITE_API_BASE_URL must be configured for production.')
}

const api = axios.create({
  baseURL: apiBaseUrl || 'http://localhost:8000/api',
  withCredentials: true,
  withXSRFToken: true,
  xsrfCookieName: 'csrftoken',
  xsrfHeaderName: 'X-CSRFToken',
  headers: {
    Accept: 'application/json',
  },
})

let refreshPromise = null
let csrfToken = null

export function setCsrfToken(token) {
  csrfToken = token
}

const isAuthRequest = (url = '') =>
  ['/auth/login/', '/auth/register/', '/auth/refresh/', '/auth/logout/', '/auth/csrf/'].some(
    (path) => url.includes(path),
  )

function expireSession() {
  authTokenStore.clear()
  window.dispatchEvent(new Event('adconnect:session-expired'))
}

function refreshAccessToken() {
  if (!refreshPromise) {
    refreshPromise = api
      .post('/auth/refresh/')
      .then((response) => {
        if (response.status === 204) {
          expireSession()
          return null
        }

        const access = response.data?.access
        if (!access) {
          throw new Error('The refresh response did not contain an access token.')
        }

        authTokenStore.set(access)
        return access
      })
      .catch((error) => {
        if (error.response?.status === 401) {
          expireSession()
          return null
        }
        window.dispatchEvent(new Event('adconnect:session-unavailable'))
        throw error
      })
      .finally(() => {
        refreshPromise = null
      })
  }

  return refreshPromise
}

api.interceptors.request.use((config) => {
  const token = authTokenStore.get()
  if (token && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${token}`
  }
  if (
    csrfToken &&
    !['get', 'head', 'options', 'trace'].includes(config.method?.toLowerCase())
  ) {
    config.headers['X-CSRFToken'] = csrfToken
  }
  return config
})

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config
    if (error.response?.status !== 401 || !originalRequest || isAuthRequest(originalRequest.url)) {
      return Promise.reject(error)
    }

    if (originalRequest._retry) {
      expireSession()
      return Promise.reject(error)
    }

    originalRequest._retry = true
    try {
      const access = await refreshAccessToken()
      if (!access) return Promise.reject(error)

      originalRequest.headers.Authorization = `Bearer ${access}`
      return api(originalRequest)
    } catch (refreshError) {
      return Promise.reject(refreshError)
    }
  },
)

export default api
