export function normalizeApiErrors(error) {
  const data = error?.response?.data
  const status = error?.response?.status

  if (status >= 500) {
    return {
      form: 'The server could not complete the request. Try again in a moment.',
      fields: {},
    }
  }

  if (!data) {
    return {
      form: 'We could not reach the server. Check your connection and try again.',
      fields: {},
    }
  }

  if (typeof data.detail === 'string') {
    return { form: data.detail, fields: {} }
  }

  const fields = {}
  Object.entries(data).forEach(([key, value]) => {
    fields[key] = Array.isArray(value) ? value[0] : String(value)
  })

  return {
    form: Object.keys(fields).length ? '' : 'The request could not be completed.',
    fields,
  }
}

export function getApiErrorMessage(error, fallback = 'The request could not be completed.') {
  const normalized = normalizeApiErrors(error)
  if (normalized.form) return normalized.form
  const messages = Object.values(normalized.fields).flat()
  return messages.length ? messages.join(' ') : fallback
}

export function getSafeRedirect(search) {
  const params = new URLSearchParams(search)
  const destination = params.get('next')

  if (!destination || !destination.startsWith('/') || destination.startsWith('//')) {
    return null
  }

  return destination
}

const VALID_ROLES = new Set(['ADMIN', 'CREATOR', 'ADVERTISER'])

export function normalizeRole(role) {
  return String(role || '').trim().toUpperCase()
}

export function hasValidRole(role) {
  return VALID_ROLES.has(normalizeRole(role))
}

export function getRoleHome(role) {
  const normalized = normalizeRole(role)
  if (normalized === 'ADMIN') return '/admin'
  if (normalized === 'CREATOR') return '/creator'
  if (normalized === 'ADVERTISER') return '/advertiser'
  return '/unauthorized'
}
