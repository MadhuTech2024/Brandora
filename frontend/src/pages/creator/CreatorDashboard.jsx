import {
  ArrowRight,
  Bell,
  BriefcaseBusiness,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Compass,
  FileCheck2,
  FileText,
  UserRound,
  Wallet,
} from 'lucide-react'
import { Link } from 'react-router-dom'

import { CreatorErrorPanel } from '../../components/creator/CreatorErrorPanel'
import { CreatorLoadingPanel } from '../../components/creator/CreatorLoadingPanel'
import { CreatorStatusBadge } from '../../components/creator/CreatorStatusBadge'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { PageHeader } from '../../components/ui/PageHeader'
import { useAuth } from '../../hooks/useAuth'
import { useCreatorResource } from '../../hooks/useCreatorResource'
import { creatorService } from '../../services/creatorService'
import { notificationService } from '../../services/notificationService'
import { paymentService } from '../../services/paymentService'

function formatCurrency(value) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(Number(value || 0))
}

export function CreatorDashboard() {
  const { user } = useAuth()
  const profile = useCreatorResource((signal) => creatorService.getProfile({ signal }), [])
  const requests = useCreatorResource(
    (signal) => creatorService.getRequests({ status: 'PENDING' }, { signal }),
    [],
  )
  const collaborations = useCreatorResource(
    (signal) => creatorService.getRequests({ status: 'ACCEPTED' }, { signal }),
    [],
  )
  const applications = useCreatorResource(
    (signal) => creatorService.getMyApplications({ page: 1 }, { signal }),
    [],
  )
  const campaigns = useCreatorResource(
    (signal) => creatorService.getCampaigns({ page: 1 }, { signal }),
    [],
  )
  const deliverables = useCreatorResource(
    (signal) => creatorService.getDeliverables({ page: 1 }, { signal }),
    [],
  )
  const earnings = useCreatorResource(
    (signal) => paymentService.getEarningsSummary({ signal }),
    [],
  )
  const notifications = useCreatorResource(
    (signal) => notificationService.getNotifications({ page: 1 }, { signal }),
    [],
  )

  const requestItems = creatorService.listData({ data: requests.data })
  const collaborationItems = creatorService.listData({ data: collaborations.data })
  const applicationItems = creatorService.listData({ data: applications.data })
  const campaignItems = creatorService.listData({ data: campaigns.data })
  const deliverableItems = creatorService.listData({ data: deliverables.data })
  const notificationItems = notifications.data?.results ?? notifications.data ?? []

  const pendingRequests = requests.data?.count ?? requestItems.length
  const acceptedCollaborations = collaborations.data?.count ?? collaborationItems.length
  const totalApplications = applications.data?.count ?? applicationItems.length
  const approvedDeliverables = deliverableItems.filter((item) => item.status === 'APPROVED').length

  const completionFields = [
    profile.data?.creator_display_name,
    profile.data?.bio,
    profile.data?.location,
    profile.data?.categories?.length,
    profile.data?.platforms?.length,
    profile.data?.image_url,
  ]
  const completion = profile.data
    ? Math.round((completionFields.filter(Boolean).length / completionFields.length) * 100)
    : 0

  const coreResources = [profile, requests, collaborations]
  const coreError = coreResources.find((resource) => resource.error)?.error
  if (coreError) {
    return (
      <CreatorErrorPanel
        message={coreError}
        onRetry={() => {
          coreResources.forEach((resource) => resource.reload())
        }}
      />
    )
  }
  const isLoading = coreResources.some((resource) => resource.isLoading)

  const applicationCounts = applicationItems.reduce((acc, item) => {
    const key = item.status || 'PENDING'
    acc[key] = (acc[key] || 0) + 1
    return acc
  }, {})

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <PageHeader
        eyebrow="Creator overview"
        eyebrowTone="accent"
        title={`Welcome back, ${profile.data?.creator_display_name || user?.full_name || 'Creator'}`}
        description="Discover published brand campaigns, track your applications, and manage active collaborations."
        actions={
          <>
            <Button as={Link} to="/creator/profile" variant="secondary">
              <UserRound size={16} /> My profile
            </Button>
            <Button as={Link} to="/creator/opportunities">
              <Compass size={16} /> Explore campaigns
            </Button>
          </>
        }
      />

      {isLoading ? (
        <CreatorLoadingPanel rows={4} />
      ) : (
        <>
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              {
                label: 'Pending invitations',
                value: pendingRequests,
                icon: Clock3,
                to: '/creator/requests',
                tone: 'bg-[var(--color-warning-soft)] text-[var(--color-warning)]',
              },
              {
                label: 'Active collaborations',
                value: acceptedCollaborations,
                icon: BriefcaseBusiness,
                to: '/creator/collaborations',
                tone: 'bg-[var(--color-accent-soft)] text-[var(--color-accent)]',
              },
              {
                label: 'Campaign applications',
                value: totalApplications,
                icon: FileText,
                to: '/creator/applications',
                tone: 'bg-[var(--color-action-soft)] text-[var(--color-action)]',
              },
              {
                label: earnings.data ? 'Available earnings' : 'Approved deliverables',
                value: earnings.data
                  ? formatCurrency(
                      earnings.data.available_amount ??
                        earnings.data.total_earned ??
                        earnings.data.net_earnings ??
                        0,
                    )
                  : approvedDeliverables,
                icon: earnings.data ? Wallet : CheckCircle2,
                to: earnings.data ? '/creator/earnings' : '/creator/deliverables',
                tone: 'bg-[var(--color-success-soft)] text-[var(--color-success)]',
              },
            ].map((stat) => {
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

          <section className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
            <div className="space-y-6">
              <Card className="p-5 sm:p-6">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h3 className="text-lg font-bold text-[var(--color-ink)]">
                      Published campaign discovery
                    </h3>
                    <p className="mt-1 text-xs text-[var(--color-muted)]">
                      Live opportunities from verified organizations
                    </p>
                  </div>
                  <Link
                    to="/creator/opportunities"
                    className="inline-flex items-center gap-1 text-sm font-semibold text-[var(--color-action)] hover:underline"
                  >
                    Browse all <ArrowRight size={15} />
                  </Link>
                </div>

                {campaigns.isLoading ? (
                  <div className="mt-5">
                    <CreatorLoadingPanel rows={2} />
                  </div>
                ) : campaignItems.length ? (
                  <div className="mt-5 grid gap-4 sm:grid-cols-2">
                    {campaignItems.slice(0, 4).map((campaign) => (
                      <Link
                        key={campaign.id}
                        to={`/campaigns/${campaign.id}`}
                        className="group flex flex-col rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 transition-[border-color,box-shadow] duration-150 hover:border-[#cbd5e1] hover:shadow-sm"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-2.5">
                            {campaign.advertiser_logo ? (
                              <img
                                src={campaign.advertiser_logo}
                                alt=""
                                className="h-9 w-9 shrink-0 rounded-[var(--radius-sm)] object-cover"
                              />
                            ) : (
                              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[var(--radius-sm)] bg-[var(--color-action-soft)] text-xs font-bold text-[var(--color-action)]">
                                {(campaign.advertiser_name || 'B').charAt(0).toUpperCase()}
                              </span>
                            )}
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-[var(--color-action)]">
                                {campaign.advertiser_name}
                              </p>
                              <p className="truncate text-sm font-bold text-[var(--color-ink)] group-hover:text-[var(--color-action)]">
                                {campaign.title}
                              </p>
                            </div>
                          </div>
                          {campaign.category && <Badge variant="neutral">{campaign.category}</Badge>}
                        </div>
                        <div className="mt-4 flex items-center justify-between border-t border-[var(--color-border)] pt-3 text-xs text-[var(--color-muted)]">
                          <span className="font-semibold text-[var(--color-ink)]">
                            {formatCurrency(campaign.budget)}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <CalendarDays size={13} /> {campaign.end_date}
                          </span>
                        </div>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <p className="mt-5 text-sm text-[var(--color-muted)]">
                    No published campaigns are available right now.
                  </p>
                )}
              </Card>

              <div className="grid gap-6 md:grid-cols-2">
                <Card className="p-5 sm:p-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-bold text-[var(--color-ink)]">Recent invitations</h3>
                      <p className="mt-0.5 text-xs text-[var(--color-muted)]">
                        Direct requests waiting for response
                      </p>
                    </div>
                    <Link
                      to="/creator/requests"
                      className="text-sm font-semibold text-[var(--color-action)] hover:underline"
                    >
                      View all
                    </Link>
                  </div>
                  {requestItems.length ? (
                    <div className="mt-4 divide-y divide-[var(--color-border)]">
                      {requestItems.slice(0, 3).map((request) => (
                        <Link
                          key={request.id}
                          to="/creator/requests"
                          className="flex items-center justify-between gap-3 py-3 transition-colors hover:bg-[var(--color-surface-subtle)]"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-[var(--color-ink)]">
                              {request.campaign_title}
                            </p>
                            <p className="mt-0.5 truncate text-xs text-[var(--color-muted)]">
                              {request.advertiser_name}
                            </p>
                          </div>
                          <CreatorStatusBadge status={request.status} />
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-5 text-sm text-[var(--color-muted)]">
                      No pending invitations right now.
                    </p>
                  )}
                </Card>

                <Card className="p-5 sm:p-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-bold text-[var(--color-ink)]">Application status</h3>
                      <p className="mt-0.5 text-xs text-[var(--color-muted)]">
                        Summary of your campaign pitches
                      </p>
                    </div>
                    <Link
                      to="/creator/applications"
                      className="text-sm font-semibold text-[var(--color-action)] hover:underline"
                    >
                      Manage
                    </Link>
                  </div>
                  {applicationItems.length ? (
                    <div className="mt-4 space-y-2.5">
                      {Object.entries(applicationCounts).map(([statusKey, count]) => (
                        <div
                          key={statusKey}
                          className="flex items-center justify-between rounded-[var(--radius-md)] bg-[var(--color-surface-subtle)] px-3.5 py-2.5"
                        >
                          <CreatorStatusBadge status={statusKey} />
                          <span className="text-sm font-bold text-[var(--color-ink)]">{count}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-5 text-sm text-[var(--color-muted)]">
                      You have not applied to any campaigns yet.
                    </p>
                  )}
                </Card>
              </div>
            </div>

            <div className="space-y-6">
              <Card className="p-5 sm:p-6">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-[var(--color-ink)]">Profile completion</h3>
                  <span className="text-sm font-extrabold text-[var(--color-accent)]">
                    {completion}%
                  </span>
                </div>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-[var(--color-brand-soft)]">
                  <div
                    className="h-full rounded-full bg-[var(--color-accent)] transition-[width] duration-300"
                    style={{ width: `${completion}%` }}
                  />
                </div>
                <p className="mt-3 text-sm leading-6 text-[var(--color-muted)]">
                  {completion === 100
                    ? 'Your creator profile is complete and ready for brand evaluation.'
                    : 'Add your photo, bio, categories, and platforms so brands can evaluate your fit.'}
                </p>
                <Button as={Link} to="/creator/profile" variant="secondary" className="mt-4 w-full">
                  {completion === 100 ? 'View profile' : 'Complete profile'}
                </Button>
              </Card>

              <Card className="p-5 sm:p-6">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-[var(--color-ink)]">Recent notifications</h3>
                  <Link
                    to="/notifications"
                    className="text-xs font-semibold text-[var(--color-action)] hover:underline"
                  >
                    View all
                  </Link>
                </div>
                {notificationItems.length ? (
                  <div className="mt-4 space-y-3">
                    {notificationItems.slice(0, 4).map((item) => (
                      <Link
                        key={item.id}
                        to="/notifications"
                        className="flex items-start gap-2.5 rounded-[var(--radius-md)] p-2 transition-colors hover:bg-[var(--color-surface-subtle)]"
                      >
                        <Bell
                          size={15}
                          className={`mt-0.5 shrink-0 ${
                            item.is_read ? 'text-[var(--color-subtle)]' : 'text-[var(--color-action)]'
                          }`}
                        />
                        <div className="min-w-0">
                          <p className="line-clamp-2 text-xs font-medium text-[var(--color-ink)]">
                            {item.title || item.message}
                          </p>
                        </div>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <p className="mt-4 text-sm text-[var(--color-muted)]">No recent notifications.</p>
                )}
              </Card>

              <Card className="p-5 sm:p-6">
                <h3 className="font-bold text-[var(--color-ink)]">Active collaborations</h3>
                {collaborationItems.length ? (
                  <div className="mt-4 space-y-3">
                    {collaborationItems.slice(0, 3).map((collab) => (
                      <Link
                        key={collab.id}
                        to="/creator/collaborations"
                        className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--color-border)] p-3 text-sm transition-colors hover:bg-[var(--color-surface-subtle)]"
                      >
                        <span className="truncate font-semibold text-[var(--color-ink)]">
                          {collab.campaign_title}
                        </span>
                        <FileCheck2 size={15} className="shrink-0 text-[var(--color-accent)]" />
                      </Link>
                    ))}
                  </div>
                ) : (
                  <p className="mt-3 text-sm text-[var(--color-muted)]">
                    No active collaborations yet.
                  </p>
                )}
              </Card>
            </div>
          </section>
        </>
      )}
    </div>
  )
}
