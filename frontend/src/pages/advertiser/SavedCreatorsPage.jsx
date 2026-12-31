import { Bookmark, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'

import { AdvertiserEmptyState } from '../../components/advertiser/AdvertiserEmptyState'
import { ErrorPanel } from '../../components/advertiser/ErrorPanel'
import { LoadingPanel } from '../../components/advertiser/LoadingPanel'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { PaginationControls } from '../../components/ui/PaginationControls'
import { useAdvertiserResource } from '../../hooks/useAdvertiserResource'
import { advertiserService } from '../../services/advertiserService'
import { getApiErrorMessage } from '../../utils/authHelpers'

export function SavedCreatorsPage() {
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [removingId, setRemovingId] = useState(null)
  const [actionError, setActionError] = useState('')
  const resource = useAdvertiserResource(
    (signal) => advertiserService.getSavedCreators({ page }, { signal }),
    [page],
  )
  const items = advertiserService.listData({ data: resource.data })
  const visible = useMemo(
    () =>
      items.filter((item) =>
        item.creator.display_name.toLowerCase().includes(query.trim().toLowerCase()),
      ),
    [items, query],
  )

  const remove = async (id) => {
    setActionError('')
    setRemovingId(id)
    try {
      await advertiserService.removeSavedCreator(id)
      if (page === 1) {
        await resource.reload()
      } else {
        setPage(1)
      }
    } catch (requestError) {
      setActionError(getApiErrorMessage(requestError, 'The saved creator could not be removed.'))
    } finally {
      setRemovingId(null)
    }
  }

  return (
    <div className="mx-auto max-w-6xl">
      <div>
        <p className="text-sm font-semibold text-[var(--color-action)]">Saved talent</p>
        <h2 className="mt-2 text-3xl font-bold text-[var(--color-ink)]">Saved creators</h2>
        <p className="mt-2 text-sm text-[var(--color-muted)]">
          Keep promising creator profiles close to your campaign planning.
        </p>
      </div>
      <div className="relative mt-7 max-w-lg">
        <Search size={18} className="pointer-events-none absolute left-3.5 top-3 text-[var(--color-subtle)]" />
        <input
          value={query}
          onChange={(event) => {
            setQuery(event.target.value)
            setPage(1)
          }}
          aria-label="Search saved creators"
          placeholder="Search this page's saved creators"
          className="h-11 w-full rounded-[var(--radius-md)] border border-[var(--color-border)] pl-10 pr-3 text-sm focus:border-[var(--color-action)] focus:outline-none"
        />
      </div>
      {actionError && <p role="alert" className="mt-5 text-sm text-[var(--color-danger)]">{actionError}</p>}
      <div className="mt-6">
        {resource.error ? (
          <ErrorPanel message={resource.error} onRetry={resource.reload} />
        ) : resource.isLoading ? (
          <LoadingPanel rows={3} />
        ) : visible.length ? (
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {visible.map((item) => (
              <Card key={item.id} className="p-5">
                <div className="flex items-start gap-4">
                  {item.creator.image_url && (
                    <img src={item.creator.image_url} alt="" className="h-16 w-16 rounded-[var(--radius-md)] object-cover" />
                  )}
                  <div>
                    <h3 className="font-bold text-[var(--color-ink)]">{item.creator.display_name}</h3>
                    <p className="mt-1 text-xs text-[var(--color-muted)]">{item.creator.category || 'Creator'} · {item.creator.location || 'Location unavailable'}</p>
                  </div>
                </div>
                <div className="mt-5 flex gap-3">
                  <Button as={Link} to={`/advertiser/discover/${item.creator.id}`} variant="secondary" className="flex-1">
                    View profile
                  </Button>
                  <Button variant="ghost" onClick={() => remove(item.id)} disabled={removingId === item.id} aria-label={`Remove ${item.creator.display_name}`}>
                    {removingId === item.id ? 'Removing…' : 'Remove'}
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        ) : (
          <AdvertiserEmptyState
            icon={Bookmark}
            title={query ? 'No saved creators match' : 'No saved creators yet'}
            description={query ? 'Try another search.' : 'Save creators from discovery to keep them close to your campaign planning.'}
            action={!query && <Button as={Link} to="/advertiser/discover">Discover creators</Button>}
          />
        )}
      </div>
      {!resource.error && !resource.isLoading && (
        <PaginationControls data={resource.data} page={page} onPageChange={setPage} />
      )}
    </div>
  )
}
