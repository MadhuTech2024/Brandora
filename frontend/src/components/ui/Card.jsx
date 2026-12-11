export function Card({ children, className = '', as: Component = 'article' }) {
  return (
    <Component
      className={`rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-white shadow-[var(--shadow-card)] ${className}`}
    >
      {children}
    </Component>
  )
}
