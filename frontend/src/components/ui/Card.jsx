export function Card({ children, className = '', interactive = false, as: Component = 'article', ...props }) {
  return (
    <Component
      className={`rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-white shadow-[var(--shadow-card)] ${
        interactive
          ? 'transition-[transform,box-shadow,border-color] duration-200 ease-out hover:-translate-y-0.5 hover:border-[#cbd5e1] hover:shadow-[var(--shadow-card-hover)]'
          : ''
      } ${className}`}
      {...props}
    >
      {children}
    </Component>
  )
}
