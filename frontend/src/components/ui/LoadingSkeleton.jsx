export function LoadingSkeleton({ className = '' }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-[var(--radius-md)] bg-[var(--color-brand-soft)] ${className}`}
    />
  )
}
