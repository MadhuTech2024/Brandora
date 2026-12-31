import { Bookmark, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'

import { ErrorPanel } from '../../components/advertiser/ErrorPanel'
import { LoadingPanel } from '../../components/advertiser/LoadingPanel'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { PaginationControls } from '../../components/ui/PaginationControls'
import { Select } from '../../components/ui/Select'
import { useAdvertiserResource } from '../../hooks/useAdvertiserResource'
import { advertiserService } from '../../services/advertiserService'
import { getApiErrorMessage } from '../../utils/authHelpers'
import { connectionService } from '../../services/connectionService'

function formatAudience(value) {
  if (value >= 1000000) return `${(value / 1000000).toFixed(1)}M`
  if (value >= 1000) return `${Math.round(value / 1000)}K`
  return value
}

export function AdvertiserDiscoveryPage() {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [niche, setNiche] = useState('')
  const [language, setLanguage] = useState('')
  const [location, setLocation] = useState('')
  const [connectionActionId, setConnectionActionId] = useState(null)
  const [page, setPage] = useState(1)
  const [savingCreatorId, setSavingCreatorId] = useState(null)
  const [saveError, setSaveError] = useState('')
  const resource = useAdvertiserResource(
    (signal) =>
      advertiserService.getCreators({
        search: query || undefined,
        category: category || undefined,
        niche: niche || undefined,
        language: language || undefined,
        location: location || undefined,
        page,
      }, { signal }),
    [query, category, niche, language, location, page],
  )
  const creators = advertiserService.listData({ data: resource.data })
  const creatorIds = creators.map((creator) => creator.id).join(',')
  const saved = useAdvertiserResource(
    (signal) =>
      advertiserService.getSavedCreators(
        { creator_ids: creatorIds || undefined, page: 1 },
        { signal },
      ),
    [creatorIds],
  )
  const savedCreatorIds = useMemo(
    () => new Set(advertiserService.listData({ data: saved.data }).map((item) => item.creator.id)),
    [saved.data],
  )

  const toggleSaved = async (creator) => {
    if (savingCreatorId) return
    const existing = advertiserService
      .listData({ data: saved.data })
      .find((item) => item.creator.id === creator.id)
    setSavingCreatorId(creator.id)
    setSaveError('')
    try {
      if (existing) {
        await advertiserService.removeSavedCreator(existing.id)
      } else {
        await advertiserService.saveCreator(creator.id)
      }
      const response = await saved.reload()
      if (!response) {
        setSaveError('The saved creator list could not be refreshed. Try reloading this page.')
      }
    } catch (requestError) {
      setSaveError(getApiErrorMessage(requestError, 'The saved creator could not be updated.'))
    } finally {
      setSavingCreatorId(null)
    }
  }

  return (
    <div className="mx-auto max-w-6xl">
      <div>
        <p className="text-sm font-semibold text-[var(--color-action)]">Creator discovery</p>
        <h2 className="mt-2 text-3xl font-bold text-[var(--color-ink)]">Find creators for your campaigns</h2>
        <p className="mt-2 text-sm text-[var(--color-muted)]">
          Browse creator profiles available through your authenticated account.
        </p>
      </div>
      <Card className="mt-7 p-4 sm:p-5">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
          <div className="relative">
            <Search size={18} className="pointer-events-none absolute left-3.5 top-3 text-[var(--color-subtle)]" />
            <input
              value={query}
              onChange={(event) => {
                setQuery(event.target.value)
                setPage(1)
              }}
              aria-label="Search creators"
              placeholder="Search creators"
              className="h-11 w-full rounded-[var(--radius-md)] border border-[var(--color-border)] pl-10 pr-3 text-sm focus:border-[var(--color-action)] focus:outline-none"
            />
          </div>
          <Select id="creator-category" label="Category" value={category} onChange={(event) => {
            setCategory(event.target.value)
            setPage(1)
          }}>
            <option value="">All categories</option>
            {['Technology', 'Fashion', 'Beauty', 'Fitness', 'Food', 'Travel', 'Lifestyle', 'Gaming'].map((item) => <option key={item}>{item}</option>)}
          </Select>
          <input
            value={niche}
            onChange={(event) => { setNiche(event.target.value); setPage(1) }}
            aria-label="Filter by niche"
            placeholder="Niche"
            className="h-11 rounded-[var(--radius-md)] border border-[var(--color-border)] px-3 text-sm"
          />
          <input
            value={language}
            onChange={(event) => { setLanguage(event.target.value); setPage(1) }}
            aria-label="Filter by language"
            placeholder="Language"
            className="h-11 rounded-[var(--radius-md)] border border-[var(--color-border)] px-3 text-sm"
          />
          <input
            value={location}
            onChange={(event) => { setLocation(event.target.value); setPage(1) }}
            aria-label="Filter by location"
            placeholder="Location"
            className="h-11 rounded-[var(--radius-md)] border border-[var(--color-border)] px-3 text-sm"
          />
        </div>
        {(query || category || niche || language || location) && (
          <Button
            type="button"
            variant="ghost"
            className="mt-3"
            onClick={() => {
              setQuery('')
              setCategory('')
              setNiche('')
              setLanguage('')
              setLocation('')
              setPage(1)
            }}
          >
            Clear filters
          </Button>
        )}
      </Card>

      {saveError && <p role="alert" className="mt-5 text-sm text-[var(--color-danger)]">{saveError}</p>}
      {saved.error && <p role="alert" className="mt-5 text-sm text-[var(--color-danger)]">{saved.error}</p>}
      <div className="mt-6">
        {resource.error ? (
          <ErrorPanel message={resource.error} onRetry={resource.reload} />
        ) : resource.isLoading ? (
          <LoadingPanel rows={4} />
        ) : creators.length ? (
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {creators.map((creator) => (
              <Card key={creator.id} className="overflow-hidden">
                {creator.image_url && (
                  <img src={creator.image_url} alt={creator.display_name} className="aspect-[4/3] w-full object-cover" />
                )}
                <div className="p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-bold text-[var(--color-ink)]">{creator.display_name}</h3>
                      <p className="mt-1 text-xs text-[var(--color-muted)]">{creator.category || 'Creator'} · {creator.location || 'Location not provided'}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleSaved(creator)}
                      disabled={Boolean(savingCreatorId)}
                      aria-label={savedCreatorIds.has(creator.id) ? `Remove ${creator.display_name}` : `Save ${creator.display_name}`}
                      className={`grid h-9 w-9 place-items-center rounded-[var(--radius-md)] ${savedCreatorIds.has(creator.id) ? 'bg-[var(--color-action-soft)] text-[var(--color-action)]' : 'bg-[var(--color-brand-soft)] text-[var(--color-muted)]'}`}
                    >
                      <Bookmark size={17} fill={savedCreatorIds.has(creator.id) ? 'currentColor' : 'none'} />
                    </button>
                  </div>
                  <div className="mt-4 flex gap-4 border-t border-[var(--color-border)] pt-4 text-sm">
                    <div><p className="font-bold">{formatAudience(creator.audience_size)}</p><p className="text-xs text-[var(--color-muted)]">Audience</p></div>
                    <div><p className="font-bold">${Number(creator.starting_price).toLocaleString()}</p><p className="text-xs text-[var(--color-muted)]">Starting price</p></div>
                  </div>
                  {creator.biography && (
                    <p className="mt-4 line-clamp-3 text-sm leading-6 text-[var(--color-muted)]">
                      {creator.biography}
                    </p>
                  )}
                  {creator.skills?.length > 0 && (
                    <p className="mt-3 text-xs text-[var(--color-muted)]">
                      Skills: {creator.skills.join(', ')}
                    </p>
                  )}
                  {creator.languages?.length > 0 && (
                    <p className="mt-1 text-xs text-[var(--color-muted)]">
                      Languages: {creator.languages.join(', ')}
                    </p>
                  )}
                  {creator.connection_status?.connected ? (
                    <p className="mt-5 text-sm font-semibold text-[var(--color-success)]">Connected</p>
                  ) : creator.connection_status?.status === 'PENDING' ? (
                    creator.connection_status.direction === 'OUTGOING' ? (
                      <Button
                        variant="secondary"
                        className="mt-5 w-full"
                        disabled={connectionActionId === creator.id}
                        onClick={async () => {
                          setConnectionActionId(creator.id)
                          try {
                            await connectionService.cancelRequest(
                              creator.connection_status.id,
                            )
                            await resource.reload()
                          } catch (requestError) {
                            setSaveError(getApiErrorMessage(requestError, 'The request could not be cancelled.'))
                          } finally {
                            setConnectionActionId(null)
                          }
                        }}
                      >
                        Cancel request
                      </Button>
                    ) : (
                      <Button as={Link} to="/advertiser/settings" variant="secondary" className="mt-5 w-full">
                        Request received
                      </Button>
                    )
                  ) : (
                    <Button
                      variant="secondary"
                      className="mt-5 w-full"
                      disabled={connectionActionId === creator.id}
                      onClick={async () => {
                        setConnectionActionId(creator.id)
                        try {
                          await connectionService.sendRequest(creator.id)
                          await resource.reload()
                        } catch (requestError) {
                          setSaveError(getApiErrorMessage(requestError, 'The connection request could not be sent.'))
                        } finally {
                          setConnectionActionId(null)
                        }
                      }}
                    >
                      {connectionActionId === creator.id ? 'Sending…' : 'Send connection request'}
                    </Button>
                  )}
                  <Button
                    as={Link}
                    to={`/advertiser/discover/${creator.id}`}
                    variant="secondary"
                    className="mt-5 w-full"
                  >
                    View profile
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        ) : (
          <div className="rounded-[var(--radius-lg)] border border-dashed border-[var(--color-border)] bg-white p-10 text-center">
            <h3 className="font-bold text-[var(--color-ink)]">No creators are available yet</h3>
            <p className="mt-2 text-sm text-[var(--color-muted)]">Creator profiles will appear when creator accounts publish their marketplace information.</p>
          </div>
        )}
      </div>
      {!resource.error && !resource.isLoading && (
        <PaginationControls data={resource.data} page={page} onPageChange={setPage} />
      )}
    </div>
  )
}
