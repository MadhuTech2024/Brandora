import { useCallback, useEffect, useMemo, useState } from 'react'

import { dictionaries, supportedLanguages } from './dictionaries'
import { useAuth } from '../hooks/useAuth'
import api from '../services/api'
import { LocaleContext } from './localeContext'

const STORAGE_KEY = 'brandora.preferredLanguage'

function readStoredLanguage(key) {
  try {
    const saved = window.localStorage.getItem(key)
    return supportedLanguages[saved] ? saved : 'en'
  } catch {
    return 'en'
  }
}

function readInitialLanguage() {
  return readStoredLanguage(STORAGE_KEY)
}

export function LocaleProvider({ children }) {
  const [language, setLanguageState] = useState(readInitialLanguage)
  const [preferenceError, setPreferenceError] = useState('')
  const { user, refreshSession } = useAuth()

  useEffect(() => {
    document.documentElement.lang = language
    document.documentElement.dir = 'ltr'
  }, [language])

  useEffect(() => {
    const accountLanguage = user?.preferred_language
    // oxlint-disable-next-line react/set-state-in-effect
    setLanguageState(
      supportedLanguages[accountLanguage]
        ? accountLanguage
        : user?.id
          ? readStoredLanguage(`${STORAGE_KEY}:${user.id}`)
          : readInitialLanguage(),
    )
  }, [user?.id, user?.preferred_language])

  const setLanguage = useCallback(async (nextLanguage) => {
    if (!supportedLanguages[nextLanguage]) return
    setLanguageState(nextLanguage)
    setPreferenceError('')
    try {
      const key = user?.id ? `${STORAGE_KEY}:${user.id}` : STORAGE_KEY
      window.localStorage.setItem(key, nextLanguage)
    } catch {
      if (!user) return
    }

    if (user) {
      try {
        await api.patch('/auth/profile/language/', {
          preferred_language: nextLanguage,
        })
        if (!(await refreshSession())) {
          throw new Error('The saved preference could not be reloaded.')
        }
      } catch {
        setPreferenceError(
          'Language changed for this session, but could not be saved to your account.',
        )
      }
    }
  }, [refreshSession, user])

  const value = useMemo(() => ({
    language,
    setLanguage,
    preferenceError,
    supportedLanguages,
    t: (key) => dictionaries[language]?.[key] || dictionaries.en[key] || key,
  }), [language, preferenceError, setLanguage])

  return (
    <LocaleContext.Provider value={value}>
      {children}
    </LocaleContext.Provider>
  )
}
