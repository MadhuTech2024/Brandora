import { Bookmark, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'

import { ErrorPanel } from '../../components/advertiser/ErrorPanel'
import { LoadingPanel } from '../../components/advertiser/LoadingPanel'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Select } from '../../components/ui/Select'
import { useAdvertiserResource } from '../../hooks/useAdvertiserResource'
import { advertiserService } from '../../services/advertiserService'

function formatAudience(value) {
  if (value >= 1000000) return `${(value / 1000000).toFixed(1)}M`
  if (value >= 1000) return `${Math.round(value / 1000)}K`
  return value
}

export function AdvertiserDiscoveryPage() {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [platform, setPlatform] = useState('')
  const resource = useAdvertiserResource(
    () =>
      advertiserService.getCreators({
        search: query || undefined,
        category: category || undefined,
        platform: platform || undefined,
      }),
    [query, category, platform],
  )
  const creators = advertiserService.listData({ data: resource.data })
  const saved = useAdvertiserResource(() => advertiserService.getSavedCreators(), [])
  const savedCreatorIds = useMemo(
    () => new Set(advertiserService.listData({ data: saved.data }).map((item) => item.creator.id)),
    [saved.data],
  )

  const toggleSaved = async (creator) => {
    const existing = advertiserService
      .listData({ data: saved.data })
      .find((item) => item.creator.id === creator.id)
    if (existing) {
      await advertiserService.removeSavedCreator(existing.id)
    } else {
      await advertiserService.saveCreator(creator.id)
    }
    saved.reload()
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
        <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_180px_180px]">
          <div className="relative">
            <Search size={18} className="pointer-events-none absolute left-3.5 top-3 text-[var(--color-subtle)]" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              aria-label="Search creators"
              placeholder="Search creators"
              className="h-11 w-full rounded-[var(--radius-md)] border border-[var(--color-border)] pl-10 pr-3 text-sm focus:border-[var(--color-action)] focus:outline-none"
            />
          </div>
          <Select id="creator-category" label="Category" value={category} onChange={(event) => setCategory(event.target.value)}>
            <option value="">All categories</option>
            {['Technology', 'Fashion', 'Beauty', 'Fitness', 'Food', 'Travel', 'Lifestyle', 'Gaming'].map((item) => <option key={item}>{item}</option>)}
          </Select>
          <Select id="creator-platform" label="Platform" value={platform} onChange={(event) => setPlatform(event.target.value)}>
            <option value="">All platforms</option>
            {['Instagram', 'TikTok', 'YouTube'].map((item) => <option key={item}>{item}</option>)}
          </Select>
        </div>
      </Card>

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
    </div>
  )
}
