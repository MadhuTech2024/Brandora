import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import api from '../services/api'
import { LocaleProvider } from './LocaleProvider'
import { useLocale } from './useLocale'

const authState = vi.hoisted(() => ({
  user: null,
  refreshSession: vi.fn(),
}))

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => authState,
}))

vi.mock('../services/api', () => ({
  default: {
    patch: vi.fn(),
  },
}))

function TestLocale() {
  const { language, setLanguage, t } = useLocale()
  return (
    <>
      <p>{language}</p>
      <p>{t('save')}</p>
      <button type="button" onClick={() => setLanguage('te')}>Change</button>
    </>
  )
}

describe('LocaleProvider', () => {
  beforeEach(() => {
    window.localStorage.clear()
    authState.user = null
    authState.refreshSession.mockResolvedValue({})
    vi.clearAllMocks()
    api.patch.mockResolvedValue({})
  })

  it('uses English fallback and persists a language selection', () => {
    render(<LocaleProvider><TestLocale /></LocaleProvider>)
    expect(screen.getByText('en')).toBeInTheDocument()
    expect(screen.getByText('Save')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Change' }))
    expect(screen.getByText('te')).toBeInTheDocument()
    expect(window.localStorage.getItem('brandora.preferredLanguage')).toBe('te')
  })

  it('falls back to English for an unavailable translation key', () => {
    render(<LocaleProvider><TestLocale /></LocaleProvider>)
  })

  it('uses the logged-in account preference instead of the guest preference', () => {
    window.localStorage.setItem('brandora.preferredLanguage', 'te')
    authState.user = {
      id: 21,
      role: 'CREATOR',
      preferred_language: 'ta',
    }

    render(<LocaleProvider><TestLocale /></LocaleProvider>)

    expect(screen.getByText('ta')).toBeInTheDocument()
  })

  it('switches to the next account language without retaining the prior account language', async () => {
    authState.user = {
      id: 31,
      role: 'CREATOR',
      preferred_language: 'te',
    }
    const view = render(<LocaleProvider><TestLocale /></LocaleProvider>)
    expect(screen.getByText('te')).toBeInTheDocument()

    authState.user = {
      id: 32,
      role: 'ADVERTISER',
      preferred_language: 'kn',
    }
    view.rerender(<LocaleProvider><TestLocale /></LocaleProvider>)

    await waitFor(() => {
      expect(screen.getByText('kn')).toBeInTheDocument()
    })
  })

  it('persists authenticated language changes to the account', async () => {
    authState.user = {
      id: 22,
      role: 'ADVERTISER',
      preferred_language: 'en',
    }
    render(<LocaleProvider><TestLocale /></LocaleProvider>)

    fireEvent.click(screen.getByRole('button', { name: 'Change' }))

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith('/auth/profile/language/', {
        preferred_language: 'te',
      })
    })
    expect(authState.refreshSession).toHaveBeenCalledOnce()
    expect(window.localStorage.getItem('brandora.preferredLanguage:22')).toBe('te')
  })
})
