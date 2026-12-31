import { describe, expect, it } from 'vitest'

import { getApiErrorMessage, getRoleHome, getSafeRedirect, normalizeApiErrors } from './authHelpers'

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

  it('does not expose server error details and includes field validation feedback', () => {
    expect(
      normalizeApiErrors({
        response: { status: 500, data: { detail: 'internal database information' } },
      }).form,
    ).toBe('The server could not complete the request. Try again in a moment.')
    expect(
      getApiErrorMessage({
        response: { status: 400, data: { creator_id: ['An active request already exists.'] } },
      }),
    ).toBe('An active request already exists.')
  })

  it('resolves role home routes case-insensitively and falls back to unauthorized', () => {
    expect(getRoleHome('ADVERTISER')).toBe('/advertiser')
    expect(getRoleHome('advertiser')).toBe('/advertiser')
    expect(getRoleHome('CREATOR')).toBe('/creator')
    expect(getRoleHome('ADMIN')).toBe('/admin')
    expect(getRoleHome('')).toBe('/unauthorized')
  })
})
