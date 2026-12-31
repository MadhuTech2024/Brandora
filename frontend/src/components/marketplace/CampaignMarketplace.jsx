import { CalendarDays, ImageIcon, MapPin, Search, SlidersHorizontal } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'

import { CreatorErrorPanel } from '../creator/CreatorErrorPanel'
import { CreatorLoadingPanel } from '../creator/CreatorLoadingPanel'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { PageHeader } from '../ui/PageHeader'
import { PaginationControls } from '../ui/PaginationControls'
import { useCreatorResource } from '../../hooks/useCreatorResource'
import { creatorService } from '../../services/creatorService'

function formatBudget(value) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(value || 0)
}

export function CampaignMarketplace() {
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [location, setLocation] = useState('')
  const [minBudget, setMinBudget] = useState('')
  const [maxBudget, setMaxBudget] = useState('')
  const [page, setPage] = useState(1)
  const resource = useCreatorResource(
    (signal) =>
      creatorService.getCampaigns(
        {
          search: search || undefined,
          category: category || undefined,
          location: location || undefined,
          min_budget: minBudget || undefined,
          max_budget: maxBudget || undefined,
          page,
        },
        { signal },
      ),
    [search, category, location, minBudget, maxBudget, page],
  )
  const campaigns = creatorService.listData({ data: resource.data })
  const hasActiveFilters = Boolean(search || category || location || minBudget || maxBudget)

  const clearFilters = () => {
    setSearch('')
    setCategory('')
    setLocation('')
    setMinBudget('')
    setMaxBudget('')
    setPage(1)
  }

  return (
    <div className="mx-auto max-w-6xl space-y-7">
      <PageHeader
        eyebrow="Creator marketplace"
        eyebrowTone="accent"
        title="Published campaigns"
        description="Explore live promotion briefs published by verified brands and apply directly."
      />

      <Card className="p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between">
          <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--color-muted)]">
            <SlidersHorizontal size={14} /> Filter opportunities
          </span>
          {hasActiveFilters && (
            <Button type="button" variant="ghost" size="sm" onClick={clearFilters}>
              Clear filters
            </Button>
          )}
        </div>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
          <label className="relative xl:col-span-2">
            <span className="sr-only">Search campaigns</span>
            <Search
              size={18}
              className="pointer-events-none absolute left-3.5 top-3 text-[var(--color-subtle)]"
            />
            <input
              type="search"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value)
                setPage(1)
              }}
              aria-label="Search campaigns"
              placeholder="Search campaigns, products, or requirements"
              className="h-11 w-full rounded-[var(--radius-md)] border border-[var(--color-border)] bg-white pl-10 pr-3 text-sm text-[var(--color-ink)] placeholder:text-[var(--color-subtle)] focus:border-[var(--color-action)] focus:outline-none"
            />
          </label>
          <input
            value={category}
            onChange={(event) => {
              setCategory(event.target.value)
              setPage(1)
            }}
            aria-label="Filter by category"
            placeholder="Category"
            className="h-11 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-white px-3 text-sm text-[var(--color-ink)] placeholder:text-[var(--color-subtle)] focus:border-[var(--color-action)] focus:outline-none"
          />
          <input
            value={location}
            onChange={(event) => {
              setLocation(event.target.value)
              setPage(1)
            }}
            aria-label="Filter by location"
            placeholder="Location"
            className="h-11 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-white px-3 text-sm text-[var(--color-ink)] placeholder:text-[var(--color-subtle)] focus:border-[var(--color-action)] focus:outline-none"
          />
          <div className="flex gap-2">
            <input
              type="number"
              min="0"
              value={minBudget}
              onChange={(event) => {
                setMinBudget(event.target.value)
                setPage(1)
              }}
              aria-label="Minimum budget"
              placeholder="Min $"
              className="h-11 w-1/2 min-w-0 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-white px-3 text-sm text-[var(--color-ink)] placeholder:text-[var(--color-subtle)] focus:border-[var(--color-action)] focus:outline-none"
            />
            <input
              type="number"
              min="0"
              value={maxBudget}
              onChange={(event) => {
                setMaxBudget(event.target.value)
                setPage(1)
              }}
              aria-label="Maximum budget"
              placeholder="Max $"
              className="h-11 w-1/2 min-w-0 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-white px-3 text-sm text-[var(--color-ink)] placeholder:text-[var(--color-subtle)] focus:border-[var(--color-action)] focus:outline-none"
            />
          </div>
        </div>
      </Card>

      <section aria-label="Published campaigns">
        {resource.error ? (
          <CreatorErrorPanel message={resource.error} onRetry={resource.reload} />
        ) : resource.isLoading ? (
          <CreatorLoadingPanel rows={4} />
        ) : campaigns.length ? (
          <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
            {campaigns.map((campaign) => {
              const firstImage =
                typeof campaign.product_images?.[0] === 'string'
                  ? campaign.product_images[0]
                  : campaign.product_images?.[0]?.url

              return (
                <Card key={campaign.id} interactive className="group flex flex-col overflow-hidden">
                  <div className="relative aspect-[16/9] w-full overflow-hidden bg-[var(--color-brand-soft)]">
                    {firstImage ? (
                      <img
                        src={firstImage}
                        alt=""
                        className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#eef2f7] to-[#e2e8f0] text-[var(--color-subtle)]">
                        <ImageIcon size={28} />
                      </div>
                    )}
                    <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                      {campaign.category && (
                        <Badge variant="action" className="bg-white/95 shadow-xs">
                          {campaign.category}
                        </Badge>
                      )}
                    </div>
                    {campaign.application_status && (
                      <div className="absolute right-3 top-3">
                        <Badge variant="accent" className="bg-white/95 shadow-xs">
                          {campaign.application_status}
                        </Badge>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-1 flex-col p-5">
                    <div className="flex items-center gap-3">
                      {campaign.advertiser_logo ? (
                        <img
                          src={campaign.advertiser_logo}
                          alt=""
                          className="h-10 w-10 shrink-0 rounded-[var(--radius-md)] border border-[var(--color-border)] object-cover"
                        />
                      ) : (
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[var(--radius-md)] bg-[var(--color-action-soft)] text-sm font-bold text-[var(--color-action)]">
                          {(campaign.advertiser_name || 'B').charAt(0).toUpperCase()}
                        </span>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-[var(--color-action)]">
                          {campaign.advertiser_name}
                        </p>
                        {campaign.advertiser_location && (
                          <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-[var(--color-muted)]">
                            <MapPin size={12} /> {campaign.advertiser_location}
                          </p>
                        )}
                      </div>
                    </div>

                    <h2 className="mt-4 line-clamp-2 text-lg font-bold text-[var(--color-ink)]">
                      {campaign.title}
                    </h2>
                    <p className="mt-2 line-clamp-2 text-sm leading-6 text-[var(--color-muted)]">
                      {campaign.description}
                    </p>

                    {campaign.platforms?.length > 0 && (
                      <div className="mt-4 flex flex-wrap gap-1.5">
                        {campaign.platforms.slice(0, 4).map((platform) => (
                          <span
                            key={platform}
                            className="rounded-md bg-[var(--color-surface-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--color-muted)]"
                          >
                            {platform}
                          </span>
                        ))}
                      </div>
                    )}

                    <dl className="mt-auto grid grid-cols-2 gap-3 border-t border-[var(--color-border)] pt-4 text-sm">
                      <div>
                        <dt className="text-xs text-[var(--color-muted)]">Budget</dt>
                        <dd className="mt-0.5 font-bold text-[var(--color-ink)]">
                          {formatBudget(campaign.budget)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-[var(--color-muted)]">Deadline</dt>
                        <dd className="mt-0.5 flex items-center gap-1 font-semibold text-[var(--color-ink)]">
                          <CalendarDays size={13} className="text-[var(--color-muted)]" />
                          {campaign.end_date}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  <div className="border-t border-[var(--color-border)] bg-[var(--color-surface-subtle)]/50 px-5 py-3.5">
                    <Button as={Link} to={`/campaigns/${campaign.id}`} className="w-full">
                      View campaign details
                    </Button>
                  </div>
                </Card>
              )
            })}
          </div>
        ) : (
          <Card className="p-10 text-center">
            <h2 className="font-bold text-[var(--color-ink)]">No published campaigns found</h2>
            <p className="mt-2 text-sm text-[var(--color-muted)]">
              New campaigns will appear here when advertisers publish them.
            </p>
          </Card>
        )}
      </section>
      {!resource.error && !resource.isLoading && (
        <PaginationControls data={resource.data} page={page} onPageChange={setPage} />
      )}
    </div>
  )
}
