import { LoadingSkeleton } from '../ui/LoadingSkeleton'

export function CreatorLoadingPanel({ rows = 3 }) {
  return (
    <div className="space-y-3" aria-label="Loading">
      {Array.from({ length: rows }).map((_, index) => (
        <LoadingSkeleton key={index} className="h-20 w-full" />
      ))}
    </div>
  )
}
