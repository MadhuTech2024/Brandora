import {
  ArrowLeft,
  CalendarDays,
  CircleDollarSign,
  MapPin,
  Send,
  Users,
} from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'

import { CreatorErrorPanel } from '../../components/creator/CreatorErrorPanel'
import { CreatorLoadingPanel } from '../../components/creator/CreatorLoadingPanel'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Container } from '../../components/ui/Container'
import { CampaignApplicationForm } from '../../components/campaigns/CampaignApplicationForm'
import { useAuth } from '../../hooks/useAuth'
import { useCreatorResource } from '../../hooks/useCreatorResource'
import { connectionService } from '../../services/connectionService'
import { creatorService } from '../../services/creatorService'
import { getApiErrorMessage } from '../../utils/authHelpers'

function formatCurrency(value) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(Number(value || 0))
}

export function CampaignDiscoveryDetailPage() {
  const { campaignId } = useParams()
  const { user } = useAuth()
  const isCreator = user?.role === 'CREATOR'
  const [showApplyForm, setShowApplyForm] = useState(false)
  const [actionError, setActionError] = useState('')
  const [actionMessage, setActionMessage] = useState('')
  const [connectionAction, setConnectionAction] = useState('')
  const resource = useCreatorResource(
    (signal) => creatorService.getCampaign(campaignId, { signal }),
    [campaignId],
  )
  const applications = useCreatorResource(
    (signal) =>
      isCreator
        ? creatorService.getMyApplications(
            { campaign_id: campaignId },
            { signal },
          )
        : Promise.resolve({ results: [] }),
    [campaignId, isCreator],
  )
  const campaign = resource.data
  const existingApplication = creatorService.listData({
    data: applications.data,
  })[0]
  const connection = campaign?.connection_status
  const backPath = isCreator ? '/creator/opportunities' : '/creators'

  async function performConnectionAction(action) {
    if (!isCreator || connectionAction) return
    if (action === 'request' && (
      connection?.connected || connection?.status === 'PENDING'
    )) return

    setConnectionAction(action)
    setActionError('')
    setActionMessage('')
    try {
      let response
      let direction
      let successMessage

      if (action === 'request') {
        response = await connectionService.sendRequest(campaign.advertiser_id)
        direction = 'OUTGOING'
        successMessage = 'Connection request sent.'
      } else if (action === 'accept') {
        response = await connectionService.acceptRequest(connection.id)
        direction = 'INCOMING'
        successMessage = 'Connection request accepted.'
      } else if (action === 'reject') {
        response = await connectionService.rejectRequest(connection.id)
        direction = 'INCOMING'
        successMessage = 'Connection request declined.'
      } else {
        response = await connectionService.cancelRequest(connection.id)
        direction = 'OUTGOING'
        successMessage = 'Connection request cancelled.'
      }

      if (!response?.id || !response?.status) {
        setActionError('The server returned an invalid connection response. Refresh and try again.')
        return
      }

      resource.setData((current) => current && ({
        ...current,
        connection_status: {
          id: response.id,
          status: response.status,
          connected: response.status === 'ACCEPTED',
          direction,
        },
      }))
      setActionMessage(successMessage)
    } catch (error) {
      setActionError(
        error.response?.status === 401
          ? 'Your session expired. Sign in again to continue.'
          : getApiErrorMessage(error, 'The connection action could not be completed.'),
      )
    } finally {
      setConnectionAction('')
    }
  }

  const isWorkspace = isCreator
  const content = (
    <div className="mx-auto max-w-6xl">
      <Link
        to={backPath}
        className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--color-action)] hover:underline"
      >
        <ArrowLeft size={17} /> Back to campaigns
      </Link>

      <section className="mt-5">
        {resource.error ? (
          <CreatorErrorPanel message={resource.error} onRetry={resource.reload} />
        ) : resource.isLoading ? (
          <CreatorLoadingPanel rows={4} />
        ) : campaign ? (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_360px]">
            <div className="space-y-6">
              <Card className="p-6 sm:p-8">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-start gap-4">
                    {campaign.advertiser_logo ? (
                      <img
                        src={campaign.advertiser_logo}
                        alt=""
                        className="h-14 w-14 shrink-0 rounded-[var(--radius-md)] border border-[var(--color-border)] object-cover"
                      />
                    ) : (
                      <span className="grid h-14 w-14 shrink-0 place-items-center rounded-[var(--radius-md)] bg-[var(--color-action-soft)] text-lg font-bold text-[var(--color-action)]">
                        {(campaign.advertiser_name || 'B').charAt(0).toUpperCase()}
                      </span>
                    )}
                    <div>
                      <p className="text-sm font-semibold text-[var(--color-action)]">
                        {campaign.advertiser_name}
                      </p>
                      <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-[var(--color-ink)] sm:text-3xl">
                        {campaign.title}
                      </h1>
                      {campaign.advertiser_location && (
                        <p className="mt-1.5 flex items-center gap-1.5 text-xs text-[var(--color-muted)]">
                          <MapPin size={13} /> {campaign.advertiser_location}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Badge variant="action">{campaign.category}</Badge>
                    <Badge variant="neutral">{campaign.status}</Badge>
                  </div>
                </div>

                {campaign.product_images?.length > 0 && (
                  <div className="mt-6 grid gap-3 sm:grid-cols-2">
                    {campaign.product_images.map((item) => {
                      const url = typeof item === 'string' ? item : item?.url
                      return (
                        <img
                          key={url}
                          src={url}
                          alt=""
                          className="aspect-[16/10] w-full rounded-[var(--radius-md)] border border-[var(--color-border)] object-cover"
                        />
                      )
                    })}
                  </div>
                )}

                <div className="mt-7 space-y-6">
                  <section>
                    <h2 className="text-base font-bold text-[var(--color-ink)]">Campaign brief</h2>
                    <p className="mt-2 whitespace-pre-line text-sm leading-7 text-[var(--color-muted)]">
                      {campaign.description}
                    </p>
                  </section>

                  <section>
                    <h2 className="text-base font-bold text-[var(--color-ink)]">Campaign objective</h2>
                    <p className="mt-2 text-sm leading-7 text-[var(--color-muted)]">
                      {campaign.objective}
                    </p>
                  </section>

                  <section>
                    <h2 className="text-base font-bold text-[var(--color-ink)]">Target audience</h2>
                    <p className="mt-2 text-sm leading-7 text-[var(--color-muted)]">
                      {campaign.target_audience}
                    </p>
                  </section>

                  {campaign.deliverable_requirements && (
                    <section>
                      <h2 className="text-base font-bold text-[var(--color-ink)]">Deliverables</h2>
                      <p className="mt-2 whitespace-pre-line text-sm leading-7 text-[var(--color-muted)]">
                        {campaign.deliverable_requirements}
                      </p>
                    </section>
                  )}

                  {campaign.guidelines && (
                    <section>
                      <h2 className="text-base font-bold text-[var(--color-ink)]">Guidelines</h2>
                      <p className="mt-2 whitespace-pre-line text-sm leading-7 text-[var(--color-muted)]">
                        {campaign.guidelines}
                      </p>
                    </section>
                  )}

                  {campaign.platforms?.length > 0 && (
                    <section>
                      <h2 className="text-base font-bold text-[var(--color-ink)]">Platforms</h2>
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        {campaign.platforms.map((platform) => (
                          <Badge key={platform} variant="neutral">
                            {platform}
                          </Badge>
                        ))}
                      </div>
                    </section>
                  )}
                </div>
              </Card>

              {isCreator && showApplyForm && campaign.applications_open && !existingApplication && (
                <div id="campaign-apply-form">
                  <CampaignApplicationForm
                    campaignId={campaign.id}
                    onSubmitted={() => {
                      applications.reload()
                    }}
                  />
                </div>
              )}
            </div>

            <div className="space-y-5">
              <Card className="p-5 sm:p-6">
                <h2 className="text-base font-bold text-[var(--color-ink)]">Campaign summary</h2>
                <dl className="mt-4 space-y-4">
                  <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-3">
                    <dt className="flex items-center gap-2 text-xs font-medium text-[var(--color-muted)]">
                      <CircleDollarSign size={15} className="text-[var(--color-action)]" />
                      Budget
                    </dt>
                    <dd className="text-base font-extrabold text-[var(--color-ink)]">
                      {formatCurrency(campaign.budget)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-3">
                    <dt className="flex items-center gap-2 text-xs font-medium text-[var(--color-muted)]">
                      <CalendarDays size={15} className="text-[var(--color-action)]" />
                      Timeline
                    </dt>
                    <dd className="text-xs font-semibold text-[var(--color-ink)]">
                      {campaign.start_date} – {campaign.end_date}
                    </dd>
                  </div>
                  {campaign.max_creators != null && (
                    <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-3">
                      <dt className="flex items-center gap-2 text-xs font-medium text-[var(--color-muted)]">
                        <Users size={15} className="text-[var(--color-action)]" />
                        Creator slots
                      </dt>
                      <dd className="text-sm font-semibold text-[var(--color-ink)]">
                        {campaign.max_creators}
                      </dd>
                    </div>
                  )}
                </dl>

                {actionError && (
                  <p role="alert" className="mt-4 text-sm text-[var(--color-danger)]">
                    {actionError}
                  </p>
                )}

                {isCreator && (
                  <div className="mt-5 space-y-4">
                    {applications.error && (
                      <p role="alert" className="text-sm text-[var(--color-danger)]">
                        {applications.error}
                      </p>
                    )}
                    {applications.isLoading ? (
                      <p role="status" className="text-sm text-[var(--color-muted)]">
                        Checking your application…
                      </p>
                    ) : existingApplication ? (
                      <div className="rounded-[var(--radius-md)] bg-[var(--color-action-soft)] p-4">
                        <p className="text-sm font-semibold text-[var(--color-ink)]">
                          Application status: {existingApplication.status.toLowerCase()}
                        </p>
                        <Button
                          as={Link}
                          to="/creator/applications"
                          variant="secondary"
                          className="mt-3 w-full"
                        >
                          View your application
                        </Button>
                      </div>
                    ) : campaign.applications_open ? (
                      <Button
                        type="button"
                        className="w-full"
                        onClick={() => setShowApplyForm((current) => !current)}
                      >
                        <Send size={16} />
                        {showApplyForm ? 'Hide application form' : 'Apply to campaign'}
                      </Button>
                    ) : (
                      <p role="status" className="text-sm text-[var(--color-muted)]">
                        This campaign is no longer accepting applications.
                      </p>
                    )}

                    <div className="border-t border-[var(--color-border)] pt-4">
                      <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                        Organization connection
                      </p>
                      {actionMessage && (
                        <p role="status" className="mb-3 text-sm text-[var(--color-accent)]">
                          {actionMessage}
                        </p>
                      )}
                      {connection?.status === 'ACCEPTED' ? (
                        <Button type="button" variant="secondary" className="w-full" disabled>
                          Connected
                        </Button>
                      ) : connection?.status === 'PENDING' && connection.direction === 'OUTGOING' ? (
                        <div className="flex flex-col gap-2">
                          <Button type="button" variant="secondary" className="w-full" disabled>
                            Request pending
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            className="w-full"
                            onClick={() => performConnectionAction('cancel')}
                            disabled={Boolean(connectionAction)}
                          >
                            {connectionAction === 'cancel' ? 'Cancelling...' : 'Cancel request'}
                          </Button>
                        </div>
                      ) : connection?.status === 'PENDING' && connection.direction === 'INCOMING' ? (
                        <div>
                          <p className="mb-2.5 text-sm font-semibold text-[var(--color-ink)]">
                            Respond to request
                          </p>
                          <div className="flex flex-wrap gap-2">
                            <Button
                              type="button"
                              className="flex-1"
                              onClick={() => performConnectionAction('accept')}
                              disabled={Boolean(connectionAction)}
                            >
                              {connectionAction === 'accept' ? 'Accepting...' : 'Accept request'}
                            </Button>
                            <Button
                              type="button"
                              variant="secondary"
                              className="flex-1"
                              onClick={() => performConnectionAction('reject')}
                              disabled={Boolean(connectionAction)}
                            >
                              {connectionAction === 'reject' ? 'Declining...' : 'Decline request'}
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <div>
                          {connection?.status === 'REJECTED' && (
                            <p role="status" className="mb-2.5 text-xs text-[var(--color-muted)]">
                              The previous connection request was rejected. You can request again.
                            </p>
                          )}
                          {connection?.status === 'CANCELLED' && (
                            <p role="status" className="mb-2.5 text-xs text-[var(--color-muted)]">
                              The previous connection request was cancelled. You can request again.
                            </p>
                          )}
                          <Button
                            type="button"
                            variant="secondary"
                            className="w-full"
                            onClick={() => performConnectionAction('request')}
                            disabled={Boolean(connectionAction)}
                          >
                            {connectionAction === 'request'
                              ? 'Requesting...'
                              : connection?.status
                                ? 'Request again'
                                : 'Request'}
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {!user && (
                  <div className="mt-5 space-y-2.5">
                    <Button
                      as={Link}
                      className="w-full"
                      to={`/login?next=${encodeURIComponent(`/campaigns/${campaignId}`)}`}
                    >
                      Sign in to apply
                    </Button>
                    <Button
                      as={Link}
                      variant="secondary"
                      className="w-full"
                      to={`/login?next=${encodeURIComponent(`/campaigns/${campaignId}`)}`}
                    >
                      Sign in to connect with advertiser
                    </Button>
                  </div>
                )}
              </Card>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  )

  const pageClass = 'min-h-[70vh] bg-[var(--color-surface-subtle)] py-8 sm:py-12'
  if (isWorkspace) {
    return (
      <div className={pageClass}>
        <Container>{content}</Container>
      </div>
    )
  }
  return (
    <main className={pageClass}>
      <Container>{content}</Container>
    </main>
  )
}
