import { BriefcaseBusiness, Eye, ImageIcon, Pencil, Plus, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'

import { AdvertiserEmptyState } from '../../components/advertiser/AdvertiserEmptyState'
import { ErrorPanel } from '../../components/advertiser/ErrorPanel'
import { LoadingPanel } from '../../components/advertiser/LoadingPanel'
import { StatusBadge } from '../../components/advertiser/StatusBadge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { PageHeader } from '../../components/ui/PageHeader'
import { PaginationControls } from '../../components/ui/PaginationControls'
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
  const [page, setPage] = useState(1)
  const resource = useAdvertiserResource(
    (signal) =>
      advertiserService.getCampaigns(
        { search: query || undefined, status: status || undefined, page },
        { signal },
      ),
    [query, status, page],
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
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        eyebrow="Campaign management"
        title="Campaigns"
        description="Organize briefs, budgets, timelines, and creator collaborations."
        actions={
          <Button as={Link} to="/advertiser/campaigns/new">
            <Plus size={17} /> Create campaign
          </Button>
        }
      />

      <Card className="p-4 sm:p-5">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_220px] sm:items-end">
          <div className="relative">
            <Search
              size={18}
              className="pointer-events-none absolute left-3.5 top-3 text-[var(--color-subtle)]"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value)
                setPage(1)
              }}
              placeholder="Search campaigns"
              aria-label="Search campaigns"
              className="h-11 w-full rounded-[var(--radius-md)] border border-[var(--color-border)] bg-white pl-10 pr-3 text-sm focus:border-[var(--color-action)] focus:outline-none"
            />
          </div>
          <Select
            id="campaign-status"
            label="Status"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value)
              setPage(1)
            }}
          >
            {statuses.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </div>
      </Card>

      <div>
        {resource.error ? (
          <ErrorPanel message={resource.error} onRetry={resource.reload} />
        ) : resource.isLoading ? (
          <LoadingPanel rows={4} />
        ) : visible.length ? (
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left">
                <thead className="border-b border-[var(--color-border)] bg-[var(--color-surface-subtle)] text-xs uppercase tracking-wide text-[var(--color-muted)]">
                  <tr>
                    <th className="px-5 py-3.5 font-semibold">Campaign</th>
                    <th className="px-5 py-3.5 font-semibold">Status</th>
                    <th className="px-5 py-3.5 font-semibold">Budget</th>
                    <th className="px-5 py-3.5 font-semibold">Deadline</th>
                    <th className="px-5 py-3.5 font-semibold">Collaborations</th>
                    <th className="px-5 py-3.5 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {visible.map((campaign) => {
                    const thumb =
                      campaign.product_images?.[0]?.url || campaign.product_images?.[0]
                    return (
                      <tr
                        key={campaign.id}
                        className="transition-colors hover:bg-[var(--color-surface-subtle)]/70"
                      >
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3.5">
                            {thumb ? (
                              <img
                                src={thumb}
                                alt=""
                                className="h-11 w-11 shrink-0 rounded-[var(--radius-md)] border border-[var(--color-border)] object-cover"
                              />
                            ) : (
                              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[var(--radius-md)] bg-[var(--color-brand-soft)] text-[var(--color-subtle)]">
                                <ImageIcon size={17} />
                              </span>
                            )}
                            <div className="min-w-0">
                              <Link
                                to={`/advertiser/campaigns/${campaign.id}`}
                                className="font-semibold text-[var(--color-ink)] hover:text-[var(--color-action)]"
                              >
                                {campaign.title}
                              </Link>
                              <p className="mt-0.5 max-w-xs truncate text-xs text-[var(--color-muted)]">
                                {campaign.category || campaign.description}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-4">
                          <StatusBadge
                            status={
                              campaign.is_moderation_restricted ? 'RESTRICTED' : campaign.status
                            }
                          />
                        </td>
                        <td className="px-5 py-4 text-sm font-semibold text-[var(--color-ink)]">
                          {formatMoney(campaign.budget)}
                        </td>
                        <td className="px-5 py-4 text-sm text-[var(--color-muted)]">
                          {campaign.end_date}
                        </td>
                        <td className="px-5 py-4 text-sm text-[var(--color-muted)]">
                          {campaign.collaboration_count}
                        </td>
                        <td className="px-5 py-4 text-right">
                          <div className="inline-flex items-center gap-2">
                            <Button
                              as={Link}
                              to={`/advertiser/campaigns/${campaign.id}`}
                              variant="ghost"
                              size="sm"
                            >
                              <Eye size={15} /> View
                            </Button>
                            <Button
                              as={Link}
                              to={`/advertiser/campaigns/${campaign.id}`}
                              variant="secondary"
                              size="sm"
                            >
                              <Pencil size={14} /> Manage
                            </Button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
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
                ? 'No campaigns match the current search or status filter.'
                : 'Create your first campaign to start working with creators.'
            }
            action={
              <Button as={Link} to="/advertiser/campaigns/new">
                Create campaign
              </Button>
            }
          />
        )}
      </div>
      {!resource.error && !resource.isLoading && (
        <PaginationControls data={resource.data} page={page} onPageChange={setPage} />
      )}
    </div>
  )
}
