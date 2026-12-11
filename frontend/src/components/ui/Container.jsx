export function Container({ children, className = '' }) {
  return (
    <div className={`mx-auto w-full max-w-[var(--content-width)] px-[var(--space-page)] ${className}`}>
      {children}
    </div>
  )
}
