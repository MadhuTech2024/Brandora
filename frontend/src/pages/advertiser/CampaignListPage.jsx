import { BriefcaseBusiness, Plus, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'

import { AdvertiserEmptyState } from '../../components/advertiser/AdvertiserEmptyState'
import { ErrorPanel } from '../../components/advertiser/ErrorPanel'
import { LoadingPanel } from '../../components/advertiser/LoadingPanel'
import { StatusBadge } from '../../components/advertiser/StatusBadge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Select } from '../../components/ui/Select'
import { useAdvertiserResource } from '../../hooks/useAdvertiserResource'
import { advertiserService } from '../../services/advertiserService'

const statuses = [
  ['', 'All statuses'],
  ['DRAFT', 'Draft'],
  ['PUBLISHED', 'Published'],
  ['IN_PROGRESS', 'In progress'],
  ['COMPLETED', 'Completed'],
  ['CANCELLED', 'Cancelled'],
]

function formatMoney(value) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(value || 0)
}

export function CampaignListPage() {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const resource = useAdvertiserResource(
    () => advertiserService.getCampaigns({ search: query || undefined, status: status || undefined }),
    [query, status],
  )
  const campaigns = advertiserService.listData({ data: resource.data })
  const visible = useMemo(
    () =>
      [...campaigns].sort(
        (first, second) => new Date(second.created_at) - new Date(first.created_at),
      ),
    [campaigns],
  )

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-[var(--color-action)]">Campaign management</p>
          <h2 className="mt-2 text-3xl font-bold text-[var(--color-ink)]">Campaigns</h2>
          <p className="mt-2 text-sm text-[var(--color-muted)]">
            Organize briefs, budgets, timelines, and creator collaborations.
          </p>
        </div>
        <Button as={Link} to="/advertiser/campaigns/new">
          <Plus size={17} /> Create campaign
        </Button>
      </div>

      <Card className="mt-7 p-4 sm:p-5">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_220px]">
          <div className="relative">
            <Search
              size={18}
              className="pointer-events-none absolute left-3.5 top-3 text-[var(--color-subtle)]"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search campaigns"
              aria-label="Search campaigns"
              className="h-11 w-full rounded-[var(--radius-md)] border border-[var(--color-border)] pl-10 pr-3 text-sm focus:border-[var(--color-action)] focus:outline-none"
            />
          </div>
          <Select
            id="campaign-status"
            label="Status"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            {statuses.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </div>
      </Card>

      <div className="mt-5">
        {resource.error ? (
          <ErrorPanel message={resource.error} onRetry={resource.reload} />
        ) : resource.isLoading ? (
          <LoadingPanel rows={4} />
        ) : visible.length ? (
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left">
                <thead className="bg-[var(--color-surface-subtle)] text-xs uppercase tracking-wide text-[var(--color-muted)]">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Campaign</th>
                    <th className="px-5 py-3 font-semibold">Status</th>
                    <th className="px-5 py-3 font-semibold">Budget</th>
                    <th className="px-5 py-3 font-semibold">Dates</th>
                    <th className="px-5 py-3 font-semibold">Collaborations</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {visible.map((campaign) => (
                    <tr key={campaign.id} className="hover:bg-[var(--color-surface-subtle)]">
                      <td className="px-5 py-4">
                        <Link
                          to={`/advertiser/campaigns/${campaign.id}`}
                          className="font-semibold text-[var(--color-ink)] hover:text-[var(--color-action)]"
                        >
                          {campaign.title}
                        </Link>
                        <p className="mt-1 max-w-sm truncate text-xs text-[var(--color-muted)]">
                          {campaign.description}
                        </p>
                      </td>
                      <td className="px-5 py-4">
                        <StatusBadge status={campaign.status} />
                      </td>
                      <td className="px-5 py-4 text-sm font-semibold text-[var(--color-ink)]">
                        {formatMoney(campaign.budget)}
                      </td>
                      <td className="px-5 py-4 text-sm text-[var(--color-muted)]">
                        {campaign.start_date} – {campaign.end_date}
                      </td>
                      <td className="px-5 py-4 text-sm text-[var(--color-muted)]">
                        {campaign.collaboration_count}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        ) : (
          <AdvertiserEmptyState
            icon={BriefcaseBusiness}
            title="No campaigns found"
            description={
              query || status
                ? 'Try clearing the search or status filter.'
                : 'Create your first campaign to begin organizing creator collaborations.'
            }
            action={
              query || status ? (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setQuery('')
                    setStatus('')
                  }}
                >
                  Clear filters
                </Button>
              ) : (
                <Button as={Link} to="/advertiser/campaigns/new">
                  Create campaign
                </Button>
              )
            }
          />
        )}
      </div>
    </div>
  )
}
