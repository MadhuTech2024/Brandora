import { BriefcaseBusiness, CheckCircle2, Clock3, FileCheck2, Plus } from 'lucide-react'
import { Link } from 'react-router-dom'

import { CreatorErrorPanel } from '../../components/creator/CreatorErrorPanel'
import { CreatorLoadingPanel } from '../../components/creator/CreatorLoadingPanel'
import { CreatorStatusBadge } from '../../components/creator/CreatorStatusBadge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { useAuth } from '../../hooks/useAuth'
import { useCreatorResource } from '../../hooks/useCreatorResource'
import { creatorService } from '../../services/creatorService'

export function CreatorDashboard() {
  const { user } = useAuth()
  const profile = useCreatorResource(() => creatorService.getProfile(), [])
  const requests = useCreatorResource(() => creatorService.getRequests(), [])
  const collaborations = useCreatorResource(
    () => creatorService.getRequests({ status: 'ACCEPTED' }),
    [],
  )
  const deliverables = useCreatorResource(() => creatorService.getDeliverables(), [])
  const requestItems = creatorService.listData({ data: requests.data })
  const collaborationItems = creatorService.listData({ data: collaborations.data })
  const deliverableItems = creatorService.listData({ data: deliverables.data })
  const pendingRequests = requestItems.filter((item) => item.status === 'PENDING').length
  const awaitingSubmission = deliverableItems.filter(
    (item) => item.status === 'SUBMITTED' || item.status === 'REVISION_REQUESTED',
  ).length
  const approved = deliverableItems.filter((item) => item.status === 'APPROVED').length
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

  const error = profile.error || requests.error || collaborations.error || deliverables.error
  if (error) {
    return (
      <CreatorErrorPanel
        message={error}
        onRetry={() => {
          profile.reload()
          requests.reload()
          collaborations.reload()
          deliverables.reload()
        }}
      />
    )
  }
  const isLoading =
    profile.isLoading ||
    requests.isLoading ||
    collaborations.isLoading ||
    deliverables.isLoading

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <section className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-[var(--color-accent)]">Creator overview</p>
          <h2 className="mt-2 text-3xl font-bold text-[var(--color-ink)]">
            Welcome back, {profile.data?.creator_display_name || user?.full_name}
          </h2>
          <p className="mt-2 text-sm text-[var(--color-muted)]">
            Keep your profile, invitations, and creative work moving.
          </p>
        </div>
        <Button as={Link} to="/creator/profile">
          <Plus size={17} /> Update profile
        </Button>
      </section>

      {isLoading ? (
        <CreatorLoadingPanel rows={4} />
      ) : (
        <>
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              ['Pending invitations', pendingRequests, Clock3],
              ['Active collaborations', collaborationItems.length, BriefcaseBusiness],
              ['Awaiting submission', awaitingSubmission, FileCheck2],
              ['Approved deliverables', approved, CheckCircle2],
            ].map(([label, value, Icon]) => (
              <Card key={label} className="p-5">
                <span className="grid h-9 w-9 place-items-center rounded-[var(--radius-md)] bg-[var(--color-accent-soft)] text-[var(--color-accent)]">
                  <Icon size={18} />
                </span>
                <p className="mt-5 text-2xl font-bold text-[var(--color-ink)]">{value}</p>
                <p className="mt-1 text-sm text-[var(--color-muted)]">{label}</p>
              </Card>
            ))}
          </section>

          <section className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
            <Card className="p-5 sm:p-6">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-[var(--color-ink)]">Recent invitations</h3>
                  <p className="mt-1 text-xs text-[var(--color-muted)]">Requests waiting for your response</p>
                </div>
                <Link to="/creator/requests" className="text-sm font-semibold text-[var(--color-action)]">
                  View all
                </Link>
              </div>
              {requestItems.length ? (
                <div className="mt-5 divide-y divide-[var(--color-border)]">
                  {requestItems.slice(0, 4).map((request) => (
                    <Link
                      key={request.id}
                      to="/creator/requests"
                      className="flex items-center justify-between gap-4 py-4"
                    >
                      <div>
                        <p className="font-semibold text-[var(--color-ink)]">{request.campaign_title}</p>
                        <p className="mt-1 text-xs text-[var(--color-muted)]">{request.advertiser_name}</p>
                      </div>
                      <CreatorStatusBadge status={request.status} />
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="mt-6 text-sm text-[var(--color-muted)]">No collaboration invitations yet.</p>
              )}
            </Card>
            <Card className="p-5 sm:p-6">
              <h3 className="font-bold text-[var(--color-ink)]">Profile completion</h3>
              <p className="mt-2 text-3xl font-bold text-[var(--color-ink)]">{completion}%</p>
              <div className="mt-4 h-2 rounded-full bg-[var(--color-brand-soft)]">
                <div
                  className="h-2 rounded-full bg-[var(--color-accent)]"
                  style={{ width: `${completion}%` }}
                />
              </div>
              <p className="mt-4 text-sm leading-6 text-[var(--color-muted)]">
                Complete your profile details so advertisers can evaluate your work and audience.
              </p>
              <Button as={Link} to="/creator/profile" variant="secondary" className="mt-5 w-full">
                Edit profile
              </Button>
            </Card>
          </section>

          <Card className="p-5 sm:p-6">
            <h3 className="font-bold text-[var(--color-ink)]">Quick actions</h3>
            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              <Link to="/creator/requests" className="rounded-[var(--radius-md)] border border-[var(--color-border)] p-4 text-sm font-semibold hover:bg-[var(--color-brand-soft)]">
                Review invitations
              </Link>
              <Link to="/creator/deliverables" className="rounded-[var(--radius-md)] border border-[var(--color-border)] p-4 text-sm font-semibold hover:bg-[var(--color-brand-soft)]">
                Submit deliverables
              </Link>
              <Link to="/creator/portfolio" className="rounded-[var(--radius-md)] border border-[var(--color-border)] p-4 text-sm font-semibold hover:bg-[var(--color-brand-soft)]">
                Manage portfolio
              </Link>
            </div>
          </Card>
        </>
      )}
    </div>
  )
}
