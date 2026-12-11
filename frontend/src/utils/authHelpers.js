export function normalizeApiErrors(error) {
  const data = error?.response?.data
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

export function getSafeRedirect(search) {
  const params = new URLSearchParams(search)
  const destination = params.get('next')

  if (!destination || !destination.startsWith('/') || destination.startsWith('//')) {
    return null
  }

  return destination
}

export function getRoleHome(role) {
  if (role === 'ADMIN') return '/admin'
  if (role === 'CREATOR') return '/creator'
  if (role === 'ADVERTISER') return '/advertiser'
  return '/'
}
