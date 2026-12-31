import { useContext } from 'react'

import { LocaleContext } from './localeContext'
import { dictionaries, supportedLanguages } from './dictionaries'

export function useLocale() {
  const context = useContext(LocaleContext)
  if (context) return context
  return {
    language: 'en',
    setLanguage: () => {},
    supportedLanguages,
    t: (key) => dictionaries.en[key] || key,
  }
}
