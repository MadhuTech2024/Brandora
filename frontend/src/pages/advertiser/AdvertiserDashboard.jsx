import {
  ArrowRight,
  BriefcaseBusiness,
  Building2,
  CheckCircle2,
  CircleDollarSign,
  Clock3,
  FileText,
  ImageIcon,
  Plus,
} from 'lucide-react'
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

function formatDate(value) {
  if (!value) return 'Recently'
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(value))
}

export function AdvertiserDashboard() {
  const { user } = useAuth()
  const profile = useAdvertiserResource(
    (signal) => advertiserService.getAdvertiserProfile({ signal }),
    [],
  )
  const summary = useAdvertiserResource(
    (signal) => advertiserService.getDashboard({ signal }),
    [],
  )
  const campaigns = useAdvertiserResource(
    (signal) => advertiserService.getCampaigns({ page: 1 }, { signal }),
    [],
  )
  const applications = useAdvertiserResource(
    (signal) => advertiserService.getManagedApplications({ page: 1 }, { signal }),
    [],
  )

  const campaignItems = advertiserService.listData({ data: campaigns.data })
  const applicationItems = advertiserService.listData({ data: applications.data })
  const org = profile.data
  const orgLogo = org?.logo_file_url || org?.logo_url

  const draftCount = campaignItems.filter((item) => item.status === 'DRAFT').length
  const publishedCount = campaignItems.filter((item) => item.status === 'PUBLISHED').length

  const metrics = summary.data
    ? [
        {
          label: 'Active & published',
          value: summary.data.active_campaigns ?? publishedCount,
          icon: BriefcaseBusiness,
          to: '/advertiser/campaigns',
          tone: 'bg-[var(--color-action-soft)] text-[var(--color-action)]',
        },
        {
          label: 'Draft campaigns',
          value: summary.data.draft_campaigns ?? draftCount,
          icon: FileText,
          to: '/advertiser/campaigns',
          tone: 'bg-[var(--color-brand-soft)] text-[var(--color-ink)]',
        },
        {
          label: 'Pending applications',
          value:
            summary.data.pending_applications ??
            applicationItems.filter((item) => item.status === 'PENDING').length,
          icon: Clock3,
          to: '/advertiser/applications',
          tone: 'bg-[var(--color-warning-soft)] text-[var(--color-warning)]',
        },
        {
          label: 'Completed campaigns',
          value: summary.data.completed_campaigns ?? 0,
          icon: CheckCircle2,
          to: '/advertiser/campaigns',
          tone: 'bg-[var(--color-success-soft)] text-[var(--color-success)]',
        },
      ]
    : []

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <div className="flex flex-col gap-5 rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-white p-5 shadow-[var(--shadow-card)] sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="flex items-center gap-4">
          {orgLogo ? (
            <img
              src={orgLogo}
              alt={org?.business_name || 'Organization logo'}
              className="h-14 w-14 shrink-0 rounded-[var(--radius-lg)] border border-[var(--color-border)] object-cover"
            />
          ) : (
            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-[var(--radius-lg)] bg-[var(--color-action-soft)] text-[var(--color-action)]">
              <Building2 size={24} />
            </span>
          )}
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--color-action)]">
              Advertiser overview
            </p>
            <h2 className="mt-1 truncate text-2xl font-extrabold tracking-tight text-[var(--color-ink)]">
              {org?.business_name || user?.full_name || 'Organization workspace'}
            </h2>
            <p className="mt-0.5 text-sm text-[var(--color-muted)]">
              {org?.industry || 'Manage campaigns, creator applications, and active collaborations.'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button as={Link} to="/advertiser/profile" variant="secondary">
            Organization profile
          </Button>
          <Button as={Link} to="/advertiser/campaigns/new">
            <Plus size={17} /> Create campaign
          </Button>
        </div>
      </div>

      {summary.error ? (
        <ErrorPanel message={summary.error} onRetry={summary.reload} />
      ) : summary.isLoading ? (
        <LoadingPanel rows={1} />
      ) : (
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {metrics.map((stat) => {
            const Icon = stat.icon
            return (
              <Link key={stat.label} to={stat.to} className="block">
                <Card interactive className="p-5">
                  <div className="flex items-center justify-between">
                    <span className={`grid h-10 w-10 place-items-center rounded-[var(--radius-md)] ${stat.tone}`}>
                      <Icon size={18} />
                    </span>
                    <ArrowRight size={15} className="text-[var(--color-subtle)]" />
                  </div>
                  <p className="mt-4 text-2xl font-extrabold tracking-tight text-[var(--color-ink)]">
                    {stat.value}
                  </p>
                  <p className="mt-1 text-sm text-[var(--color-muted)]">{stat.label}</p>
                </Card>
              </Link>
            )
          })}
        </section>
      )}

      <section className="grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(280px,0.6fr)]">
        <div className="space-y-6">
          <Card className="p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-[var(--color-ink)]">Recent campaigns</h3>
                <p className="mt-0.5 text-xs text-[var(--color-muted)]">
                  Published and draft briefs in your workspace
                </p>
              </div>
              <Link
                to="/advertiser/campaigns"
                className="inline-flex items-center gap-1 text-sm font-semibold text-[var(--color-action)] hover:underline"
              >
                View all <ArrowRight size={15} />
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
            ) : campaignItems.length ? (
              <div className="mt-5 divide-y divide-[var(--color-border)]">
                {campaignItems.slice(0, 5).map((campaign) => {
                  const thumb = campaign.product_images?.[0]?.url || campaign.product_images?.[0]
                  return (
                    <Link
                      key={campaign.id}
                      to={`/advertiser/campaigns/${campaign.id}`}
                      className="flex items-center justify-between gap-4 py-3.5 transition-colors hover:bg-[var(--color-surface-subtle)]"
                    >
                      <div className="flex min-w-0 items-center gap-3.5">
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
                          <p className="truncate font-semibold text-[var(--color-ink)]">
                            {campaign.title}
                          </p>
                          <p className="mt-0.5 text-xs text-[var(--color-muted)]">
                            {formatCurrency(campaign.budget)} · {campaign.collaboration_count} collaborations
                          </p>
                        </div>
                      </div>
                      <StatusBadge status={campaign.is_moderation_restricted ? 'RESTRICTED' : campaign.status} />
                    </Link>
                  )
                })}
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
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-[var(--color-ink)]">Recent campaign applications</h3>
                <p className="mt-0.5 text-xs text-[var(--color-muted)]">
                  Creator proposals awaiting review
                </p>
              </div>
              <Link
                to="/advertiser/applications"
                className="text-sm font-semibold text-[var(--color-action)] hover:underline"
              >
                Review all
              </Link>
            </div>
            {applications.error ? (
              <div className="mt-4">
                <ErrorPanel message={applications.error} onRetry={applications.reload} />
              </div>
            ) : applications.isLoading ? (
              <div className="mt-4">
                <LoadingPanel rows={3} />
              </div>
            ) : applicationItems.length ? (
              <div className="mt-4 divide-y divide-[var(--color-border)]">
                {applicationItems.slice(0, 4).map((app) => (
                  <Link
                    key={app.id}
                    to="/advertiser/applications"
                    className="flex items-center justify-between gap-3 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[var(--color-ink)]">
                        {app.creator_display_name || app.creator_name || 'Creator'}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-[var(--color-muted)]">
                        {app.campaign_title} · {formatDate(app.created_at)}
                      </p>
                    </div>
                    <StatusBadge status={app.status} />
                  </Link>
                ))}
              </div>
            ) : (
              <p className="mt-4 text-sm text-[var(--color-muted)]">
                No campaign applications received yet.
              </p>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          {summary.data && (
            <Card className="p-5 sm:p-6">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                <CircleDollarSign size={15} className="text-[var(--color-action)]" />
                Total campaign budget
              </div>
              <p className="mt-3 text-3xl font-extrabold text-[var(--color-ink)]">
                {formatCurrency(summary.data.total_budget)}
              </p>
              <p className="mt-1 text-xs text-[var(--color-muted)]">
                Across {summary.data.total_campaigns} total campaigns
              </p>
              <Button as={Link} to="/advertiser/payments" variant="secondary" className="mt-4 w-full">
                View payments
              </Button>
            </Card>
          )}

          <Card className="p-5 sm:p-6">
            <h3 className="font-bold text-[var(--color-ink)]">Quick actions</h3>
            <div className="mt-4 space-y-2.5">
              <Link
                to="/advertiser/discover"
                className="flex items-center justify-between rounded-[var(--radius-md)] border border-[var(--color-border)] p-3 text-sm font-semibold text-[var(--color-ink)] transition-colors hover:bg-[var(--color-brand-soft)]"
              >
                Discover creators <ArrowRight size={16} />
              </Link>
              <Link
                to="/advertiser/applications"
                className="flex items-center justify-between rounded-[var(--radius-md)] border border-[var(--color-border)] p-3 text-sm font-semibold text-[var(--color-ink)] transition-colors hover:bg-[var(--color-brand-soft)]"
              >
                Review applications <ArrowRight size={16} />
              </Link>
              <Link
                to="/advertiser/deliverables"
                className="flex items-center justify-between rounded-[var(--radius-md)] border border-[var(--color-border)] p-3 text-sm font-semibold text-[var(--color-ink)] transition-colors hover:bg-[var(--color-brand-soft)]"
              >
                Review deliverables <ArrowRight size={16} />
              </Link>
            </div>
          </Card>
        </div>
      </section>
    </div>
  )
}
