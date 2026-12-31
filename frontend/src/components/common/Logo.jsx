import { Link } from 'react-router-dom'

export function Logo({ compact = false, inverse = false }) {
  return (
    <Link
      to="/"
      className="inline-flex items-center gap-2.5 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-action)] focus-visible:ring-offset-2"
      aria-label="Brandora home"
    >
      <span
        className={`grid h-9 w-9 place-items-center rounded-[var(--radius-md)] text-lg font-extrabold tracking-tight shadow-sm ${
          inverse
            ? 'bg-white text-[var(--color-brand)]'
            : 'bg-[var(--color-brand)] text-white'
        }`}
      >
        B
      </span>
      {!compact && (
        <span
          className={`font-[Manrope,Inter,sans-serif] text-xl font-extrabold tracking-tight ${
            inverse ? 'text-white' : 'text-[var(--color-ink)]'
          }`}
        >
          Brand<span className={inverse ? 'text-[#5cd1bf]' : 'text-[var(--color-accent)]'}>ora</span>
        </span>
      )}
    </Link>
  )
}
