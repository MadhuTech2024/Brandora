import axios from 'axios'
import { afterEach, describe, expect, it, vi } from 'vitest'

import api, { normalizeApiBaseUrl, setCsrfToken } from './api'
import { authTokenStore } from './authTokenStore'

const originalAdapter = api.defaults.adapter

function response(config, status, data = null) {
  return {
    config,
    data,
    headers: {},
    status,
    statusText: '',
  }
}

function unauthorized(config) {
  const errorResponse = response(config, 401, { detail: 'Authentication required.' })
  return Promise.reject(
    new axios.AxiosError(
      'Unauthorized',
      axios.AxiosError.ERR_BAD_REQUEST,
      config,
      null,
      errorResponse,
    ),
  )
}

afterEach(() => {
  api.defaults.adapter = originalAdapter
  authTokenStore.clear()
  setCsrfToken(null)
  vi.restoreAllMocks()
})

describe('API authentication interceptor', () => {
  it('adds the fetched CSRF token to unsafe requests', async () => {
    let csrfHeader
    api.defaults.adapter = async (config) => {
      csrfHeader = config.headers['X-CSRFToken']
      return response(config, 200, { ok: true })
    }
    setCsrfToken('masked-csrf-token')

    await api.post('/auth/login/', {})

    expect(csrfHeader).toBe('masked-csrf-token')
  })

  it('shares one refresh request between concurrent unauthorized calls', async () => {
    let refreshCalls = 0
    const authorizationHeaders = []
    api.defaults.adapter = async (config) => {
      if (config.url === '/auth/refresh/') {
        refreshCalls += 1
        await new Promise((resolve) => setTimeout(resolve, 10))
        return response(config, 200, { access: 'new-access-token' })
      }

      authorizationHeaders.push(config.headers.Authorization)
      if (config.headers.Authorization === 'Bearer new-access-token') {
        return response(config, 200, { ok: true })
      }
      return unauthorized(config)
    }
    authTokenStore.set('old-access-token')

    const results = await Promise.all([api.get('/protected'), api.get('/protected')])

    expect(results).toHaveLength(2)
    expect(refreshCalls).toBe(1)
    expect(authorizationHeaders).toEqual([
      'Bearer old-access-token',
      'Bearer old-access-token',
      'Bearer new-access-token',
      'Bearer new-access-token',
    ])
    expect(authTokenStore.get()).toBe('new-access-token')
  })

  it('expires the session when refresh returns no content', async () => {
    const onExpired = vi.fn()
    window.addEventListener('adconnect:session-expired', onExpired)
    api.defaults.adapter = async (config) => {
      if (config.url === '/auth/refresh/') return response(config, 204)
      return unauthorized(config)
    }
    authTokenStore.set('old-access-token')

    await expect(api.get('/protected')).rejects.toMatchObject({
      response: { status: 401 },
    })

    expect(onExpired).toHaveBeenCalledOnce()
    expect(authTokenStore.get()).toBeNull()
    window.removeEventListener('adconnect:session-expired', onExpired)
  })

  it('preserves the token and reports a retryable state when refresh is unavailable', async () => {
    const onUnavailable = vi.fn()
    window.addEventListener('adconnect:session-unavailable', onUnavailable)
    api.defaults.adapter = async (config) => {
      if (config.url === '/auth/refresh/') throw new Error('Network Error')
      return unauthorized(config)
    }
    authTokenStore.set('old-access-token')

    await expect(api.get('/protected')).rejects.toThrow('Network Error')

    expect(onUnavailable).toHaveBeenCalledOnce()
    expect(authTokenStore.get()).toBe('old-access-token')
    window.removeEventListener('adconnect:session-unavailable', onUnavailable)
  })
})

describe('normalizeApiBaseUrl', () => {
  it('appends /api once when missing or when trailing slashes are present', () => {
    expect(normalizeApiBaseUrl('https://brandora-api-er0r.onrender.com')).toBe(
      'https://brandora-api-er0r.onrender.com/api',
    )
    expect(normalizeApiBaseUrl('https://brandora-api-er0r.onrender.com/')).toBe(
      'https://brandora-api-er0r.onrender.com/api',
    )
    expect(normalizeApiBaseUrl('https://brandora-api-er0r.onrender.com/api')).toBe(
      'https://brandora-api-er0r.onrender.com/api',
    )
    expect(normalizeApiBaseUrl('https://brandora-api-er0r.onrender.com/api/')).toBe(
      'https://brandora-api-er0r.onrender.com/api',
    )
    expect(normalizeApiBaseUrl('')).toBe('')
  })

  it('resolves auth endpoints under /api even when paths start with /', () => {
    const client = axios.create({
      baseURL: normalizeApiBaseUrl('https://brandora-api-er0r.onrender.com'),
    })
    expect(client.getUri({ url: '/auth/csrf/' })).toBe(
      'https://brandora-api-er0r.onrender.com/api/auth/csrf/',
    )
    expect(client.getUri({ url: '/auth/login/' })).toBe(
      'https://brandora-api-er0r.onrender.com/api/auth/login/',
    )
    expect(client.getUri({ url: '/auth/register/' })).toBe(
      'https://brandora-api-er0r.onrender.com/api/auth/register/',
    )
  })
})
