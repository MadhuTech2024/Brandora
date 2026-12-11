import { Link } from 'react-router-dom'

export function Logo({ compact = false, inverse = false }) {
  return (
    <Link
      to="/"
      className="inline-flex items-center gap-2.5 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-action)] focus-visible:ring-offset-2"
      aria-label="AdConnect home"
    >
      <span
        className={`grid h-9 w-9 place-items-center rounded-[var(--radius-md)] text-lg font-bold ${
          inverse ? 'bg-white text-[var(--color-brand)]' : 'bg-[var(--color-brand)] text-white'
        }`}
      >
        A
      </span>
      {!compact && (
        <span className={`text-xl font-bold tracking-tight ${inverse ? 'text-white' : 'text-[var(--color-ink)]'}`}>
          Ad<span className={inverse ? 'text-[#87D8CC]' : 'text-[var(--color-action)]'}>Connect</span>
        </span>
      )}
    </Link>
  )
}
