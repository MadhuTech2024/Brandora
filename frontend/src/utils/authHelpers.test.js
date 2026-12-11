import { describe, expect, it } from 'vitest'

import { getSafeRedirect, normalizeApiErrors } from './authHelpers'

describe('authHelpers', () => {
  it('normalizes detail and field validation errors', () => {
    expect(
      normalizeApiErrors({
        response: { data: { detail: 'The email or password is incorrect.' } },
      }),
    ).toEqual({
      form: 'The email or password is incorrect.',
      fields: {},
    })

    expect(
      normalizeApiErrors({
        response: {
          data: { email: ['An account with this email already exists.'] },
        },
      }),
    ).toEqual({
      form: '',
      fields: { email: 'An account with this email already exists.' },
    })
  })

  it('allows only safe local redirect destinations', () => {
    expect(getSafeRedirect('?next=%2Fcreators%2Fmaya-chen')).toBe('/creators/maya-chen')
    expect(getSafeRedirect('?next=https%3A%2F%2Fexample.com')).toBeNull()
    expect(getSafeRedirect('?next=%2F%2Fexample.com')).toBeNull()
  })
})
