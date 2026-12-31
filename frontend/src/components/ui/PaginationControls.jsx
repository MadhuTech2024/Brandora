import { Button } from './Button'

export function PaginationControls({ data, page, onPageChange, isLoading = false }) {
  if (!Array.isArray(data?.results) || !Number.isInteger(data.count)) return null

  return (
    <nav
      aria-label="Pagination"
      className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
    >
      <p role="status" className="text-sm text-[var(--color-muted)]">
        Page {page} · {data.count} total results
      </p>
      <div className="flex gap-2">
        <Button
          variant="secondary"
          size="sm"
          disabled={!data.previous || isLoading}
          onClick={() => onPageChange(page - 1)}
        >
          Previous
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={!data.next || isLoading}
          onClick={() => onPageChange(page + 1)}
        >
          Next
        </Button>
      </div>
    </nav>
  )
}
