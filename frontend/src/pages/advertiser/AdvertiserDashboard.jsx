import { ArrowRight, BriefcaseBusiness, CheckCircle2, Clock3, Plus } from 'lucide-react'
import { Link } from 'react-router-dom'

import { AdvertiserEmptyState } from '../../components/advertiser/AdvertiserEmptyState'
import { ErrorPanel } from '../../components/advertiser/ErrorPanel'
import { LoadingPanel } from '../../components/advertiser/LoadingPanel'
import { StatusBadge } from '../../components/advertiser/StatusBadge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { useAdvertiserResource } from '../../hooks/useAdvertiserResource'
import { useAuth } from '../../hooks/useAuth'
import { advertiserService } from '../../services/advertiserService'

function formatCurrency(value) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(value || 0)
}

export function AdvertiserDashboard() {
  const { user } = useAuth()
  const summary = useAdvertiserResource(() => advertiserService.getDashboard(), [])
  const campaigns = useAdvertiserResource(
    () => advertiserService.getCampaigns({ page_size: 4 }),
    [],
  )

  const metrics = summary.data
    ? [
        ['Total campaigns', summary.data.total_campaigns, BriefcaseBusiness],
        ['Active campaigns', summary.data.active_campaigns, Clock3],
        ['Pending requests', summary.data.pending_requests, Clock3],
        ['Completed campaigns', summary.data.completed_campaigns, CheckCircle2],
      ]
    : []

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <section className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-[var(--color-action)]">Advertiser overview</p>
          <h2 className="mt-2 text-3xl font-bold text-[var(--color-ink)]">
            Welcome back, {user?.full_name || 'Advertiser'}
          </h2>
          <p className="mt-2 text-sm text-[var(--color-muted)]">
            Manage campaigns and keep creator collaborations moving.
          </p>
        </div>
        <Button as={Link} to="/advertiser/campaigns/new">
          <Plus size={17} /> Create campaign
        </Button>
      </section>

      {summary.error ? (
        <ErrorPanel message={summary.error} onRetry={summary.reload} />
      ) : summary.isLoading ? (
        <LoadingPanel rows={1} />
      ) : (
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {metrics.map(([label, value, Icon]) => (
            <Card key={label} className="p-5">
              <span className="grid h-9 w-9 place-items-center rounded-[var(--radius-md)] bg-[var(--color-action-soft)] text-[var(--color-action)]">
                <Icon size={18} />
              </span>
              <p className="mt-5 text-2xl font-bold text-[var(--color-ink)]">{value}</p>
              <p className="mt-1 text-sm text-[var(--color-muted)]">{label}</p>
            </Card>
          ))}
        </section>
      )}

      <section className="grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(280px,0.6fr)]">
        <Card className="p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-bold text-[var(--color-ink)]">Recent campaigns</h3>
              <p className="mt-1 text-xs text-[var(--color-muted)]">Your latest campaign activity</p>
            </div>
            <Link
              to="/advertiser/campaigns"
              className="text-sm font-semibold text-[var(--color-action)]"
            >
              View all
            </Link>
          </div>
          {campaigns.error ? (
            <div className="mt-5">
              <ErrorPanel message={campaigns.error} onRetry={campaigns.reload} />
            </div>
          ) : campaigns.isLoading ? (
            <div className="mt-5">
              <LoadingPanel rows={3} />
            </div>
          ) : advertiserService.listData({ data: campaigns.data }).length ? (
            <div className="mt-5 divide-y divide-[var(--color-border)]">
              {advertiserService.listData({ data: campaigns.data }).map((campaign) => (
                <Link
                  key={campaign.id}
                  to={`/advertiser/campaigns/${campaign.id}`}
                  className="flex items-center justify-between gap-4 py-4"
                >
                  <div>
                    <p className="font-semibold text-[var(--color-ink)]">{campaign.title}</p>
                    <p className="mt-1 text-xs text-[var(--color-muted)]">
                      {formatCurrency(campaign.budget)} · {campaign.collaboration_count} collaborations
                    </p>
                  </div>
                  <StatusBadge status={campaign.status} />
                </Link>
              ))}
            </div>
          ) : (
            <div className="mt-5">
              <AdvertiserEmptyState
                icon={BriefcaseBusiness}
                title="No campaigns yet"
                description="Create your first campaign to begin organizing creator collaborations."
                action={
                  <Button as={Link} to="/advertiser/campaigns/new">
                    Create campaign
                  </Button>
                }
              />
            </div>
          )}
        </Card>

        <Card className="p-5 sm:p-6">
          <h3 className="font-bold text-[var(--color-ink)]">Quick actions</h3>
          <div className="mt-5 space-y-3">
            <Link
              to="/advertiser/discover"
              className="flex items-center justify-between rounded-[var(--radius-md)] border border-[var(--color-border)] p-3 text-sm font-semibold text-[var(--color-ink)] hover:bg-[var(--color-brand-soft)]"
            >
              Discover creators <ArrowRight size={16} />
            </Link>
            <Link
              to="/advertiser/requests"
              className="flex items-center justify-between rounded-[var(--radius-md)] border border-[var(--color-border)] p-3 text-sm font-semibold text-[var(--color-ink)] hover:bg-[var(--color-brand-soft)]"
            >
              Review requests <ArrowRight size={16} />
            </Link>
            <Link
              to="/advertiser/deliverables"
              className="flex items-center justify-between rounded-[var(--radius-md)] border border-[var(--color-border)] p-3 text-sm font-semibold text-[var(--color-ink)] hover:bg-[var(--color-brand-soft)]"
            >
              Review deliverables <ArrowRight size={16} />
            </Link>
          </div>
          {summary.data && (
            <div className="mt-6 border-t border-[var(--color-border)] pt-5">
              <p className="text-xs text-[var(--color-muted)]">Total campaign budget</p>
              <p className="mt-1 text-xl font-bold text-[var(--color-ink)]">
                {formatCurrency(summary.data.total_budget)}
              </p>
            </div>
          )}
        </Card>
      </section>
    </div>
  )
}
