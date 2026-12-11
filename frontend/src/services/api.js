import axios from 'axios'

import { authTokenStore } from './authTokenStore'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api',
  withCredentials: true,
  withXSRFToken: true,
  xsrfCookieName: 'csrftoken',
  xsrfHeaderName: 'X-CSRFToken',
  headers: {
    Accept: 'application/json',
  },
})

let refreshPromise = null

const isAuthRequest = (url = '') =>
  ['/auth/login/', '/auth/register/', '/auth/refresh/', '/auth/logout/', '/auth/csrf/'].some(
    (path) => url.includes(path),
  )

api.interceptors.request.use((config) => {
  const token = authTokenStore.get()
  if (token && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config
    if (
      error.response?.status !== 401 ||
      !originalRequest ||
      originalRequest._retry ||
      isAuthRequest(originalRequest.url)
    ) {
      return Promise.reject(error)
    }

    originalRequest._retry = true
    try {
      refreshPromise ||= api.post('/auth/refresh/')
      const refreshResponse = await refreshPromise
      authTokenStore.set(refreshResponse.data.access)
      originalRequest.headers.Authorization = `Bearer ${refreshResponse.data.access}`
      return api(originalRequest)
    } catch (refreshError) {
      authTokenStore.clear()
      window.dispatchEvent(new Event('adconnect:session-expired'))
      return Promise.reject(refreshError)
    } finally {
      refreshPromise = null
    }
  },
)

export default api
