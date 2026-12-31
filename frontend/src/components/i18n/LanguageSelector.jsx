import { useLocale } from '../../i18n/useLocale'

export function LanguageSelector({ className = '' }) {
  const { language, setLanguage, supportedLanguages, t, preferenceError } = useLocale()
  return (
    <div className={className}>
      <label className="flex items-center gap-2 text-sm">
        <span className="hidden font-semibold text-[var(--color-muted)] sm:inline">{t('language')}</span>
        <select
          aria-label={t('language')}
          value={language}
          onChange={(event) => setLanguage(event.target.value)}
          className="h-10 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-white px-2 text-sm"
        >
          {Object.entries(supportedLanguages).map(([code, details]) => (
            <option key={code} value={code}>{details.label}</option>
          ))}
        </select>
      </label>
      {preferenceError && <p role="alert" className="mt-1 text-xs text-[var(--color-danger)]">{preferenceError}</p>}
    </div>
  )
}
