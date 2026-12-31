import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'

import { ErrorPanel } from '../../components/advertiser/ErrorPanel'
import { LoadingPanel } from '../../components/advertiser/LoadingPanel'
import { StatusBadge } from '../../components/advertiser/StatusBadge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import { PaginationControls } from '../../components/ui/PaginationControls'
import { Select } from '../../components/ui/Select'
import { useAdvertiserResource } from '../../hooks/useAdvertiserResource'
import { advertiserService } from '../../services/advertiserService'
import { getApiErrorMessage } from '../../utils/authHelpers'

const statusOptions = [
  ['', 'All applications'],
  ['PENDING', 'Pending'],
  ['ACCEPTED', 'Accepted'],
  ['REJECTED', 'Rejected'],
  ['WITHDRAWN', 'Withdrawn'],
]

function formatCompensation(value) {
  if (value == null) return 'Not specified'
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
  }).format(Number(value))
}

export function AdvertiserApplicationsPage() {
  const [searchParams] = useSearchParams()
  const [campaignId, setCampaignId] = useState(searchParams.get('campaign_id') || '')
  const [status, setStatus] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [decision, setDecision] = useState(null)
  const [decisionReason, setDecisionReason] = useState('')
  const [decisionError, setDecisionError] = useState('')
  const [actionMessage, setActionMessage] = useState('')
  const [isDeciding, setIsDeciding] = useState(false)
  const applications = useAdvertiserResource(
    (signal) =>
      advertiserService.getManagedApplications(
        {
          campaign_id: campaignId || undefined,
          status: status || undefined,
          search: search || undefined,
          page,
        },
        { signal },
      ),
    [campaignId, status, search, page],
  )
  const campaigns = useAdvertiserResource(
    (signal) => advertiserService.getCampaigns({ page: 1 }, { signal }),
    [],
  )
  const items = advertiserService.listData({ data: applications.data })
  const campaignItems = advertiserService.listData({ data: campaigns.data })

  const chooseDecision = (application, action) => {
    setDecision({ application, action })
    setDecisionReason('')
    setDecisionError('')
    setActionMessage('')
  }

  const submitDecision = async () => {
    if (!decision || isDeciding) return
    setIsDeciding(true)
    setDecisionError('')
    try {
      if (decision.action === 'accept') {
        await advertiserService.acceptCampaignApplication(decision.application.id)
      } else {
        await advertiserService.rejectCampaignApplication(
          decision.application.id,
          decisionReason.trim(),
        )
      }
      setActionMessage(
        decision.action === 'accept'
          ? 'Application accepted and collaboration created.'
          : 'Application rejected.',
      )
      setDecision(null)
      await applications.reload()
    } catch (error) {
      setDecisionError(
        getApiErrorMessage(error, 'The application decision could not be saved.'),
      )
    } finally {
      setIsDeciding(false)
    }
  }

  return (
    <div className="mx-auto max-w-6xl">
      <p className="text-sm font-semibold text-[var(--color-action)]">Campaign management</p>
      <h1 className="mt-2 text-3xl font-bold text-[var(--color-ink)]">Campaign applications</h1>
      <p className="mt-2 text-sm text-[var(--color-muted)]">
        Review proposals for your campaigns. Accepting creates a collaboration in the existing workflow.
      </p>
      {actionMessage && (
        <p role="status" className="mt-4 text-sm text-[var(--color-success)]">
          {actionMessage}
        </p>
      )}
      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <Select
          id="application-campaign"
          label="Campaign"
          value={campaignId}
          onChange={(event) => {
            setCampaignId(event.target.value)
            setPage(1)
          }}
        >
          <option value="">All campaigns</option>
          {campaignItems.map((campaign) => (
            <option key={campaign.id} value={campaign.id}>{campaign.title}</option>
          ))}
        </Select>
        <Select
          id="application-status"
          label="Status"
          value={status}
          onChange={(event) => {
            setStatus(event.target.value)
            setPage(1)
          }}
        >
          {statusOptions.map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </Select>
        <Input
          id="application-search"
          label="Search applicants or proposals"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value)
            setPage(1)
          }}
        />
      </div>
      {campaigns.error && (
        <p role="alert" className="mt-3 text-sm text-[var(--color-danger)]">
          Campaign filters could not be loaded: {campaigns.error}
        </p>
      )}
      {applications.error ? (
        <div className="mt-5">
          <ErrorPanel message={applications.error} onRetry={applications.reload} />
        </div>
      ) : applications.isLoading ? (
        <div className="mt-5"><LoadingPanel rows={4} /></div>
      ) : items.length ? (
        <div className="mt-5 space-y-4">
          {items.map((application) => (
            <Card key={application.id} className="p-5 sm:p-6">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <h2 className="text-lg font-bold text-[var(--color-ink)]">
                    {application.campaign_title}
                  </h2>
                  <p className="mt-1 text-sm text-[var(--color-muted)]">
                    {application.creator_name} · Submitted{' '}
                    {new Date(application.created_at).toLocaleDateString()}
                  </p>
                </div>
                <StatusBadge status={application.status} />
              </div>
              <h3 className="mt-4 text-sm font-semibold text-[var(--color-ink)]">Creator proposal</h3>
              <p className="mt-1 whitespace-pre-line text-sm leading-6 text-[var(--color-muted)]">
                {application.proposal_message}
              </p>
              <p className="mt-3 text-sm font-semibold text-[var(--color-ink)]">
                {application.status === 'ACCEPTED' ? 'Agreed compensation: ' : 'Proposed compensation: '}
                {formatCompensation(application.proposed_compensation)}
              </p>
              {application.max_creators != null && (
                <p className="mt-2 text-sm text-[var(--color-muted)]">
                  Capacity: {application.active_creator_count} of {application.max_creators}
                  {' · '}{application.remaining_slots} slots remaining
                </p>
              )}
              {application.decision_reason && (
                <p className="mt-3 text-sm text-[var(--color-muted)]">
                  Decision note: {application.decision_reason}
                </p>
              )}
              {application.portfolio_references?.length > 0 && (
                <div className="mt-4">
                  <h3 className="text-sm font-semibold text-[var(--color-ink)]">
                    Shared public portfolio references
                  </h3>
                  <ul className="mt-2 space-y-2">
                    {application.portfolio_references.map((item) => (
                      <li key={item.id} className="text-sm">
                        <span className="font-semibold">{item.title}</span>
                        {item.description && (
                          <span className="text-[var(--color-muted)]"> — {item.description}</span>
                        )}
                        {item.external_url && (
                          <a
                            href={item.external_url}
                            target="_blank"
                            rel="noreferrer"
                            className="ml-2 font-semibold text-[var(--color-action)] underline"
                          >
                            Open
                          </a>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {application.status === 'ACCEPTED' && application.resulting_collaboration_id && (
                <Button as={Link} to="/advertiser/requests" variant="secondary" size="sm" className="mt-4">
                  View collaboration workflow
                </Button>
              )}
              {application.status === 'PENDING' && (
                <div className="mt-5 flex flex-wrap gap-3">
                  <Button onClick={() => chooseDecision(application, 'accept')}>
                    Accept application
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => chooseDecision(application, 'reject')}
                  >
                    Reject application
                  </Button>
                </div>
              )}
            </Card>
          ))}
        </div>
      ) : (
        <Card className="mt-5 p-8 text-center">
          <h2 className="font-bold text-[var(--color-ink)]">No applications found</h2>
          <p className="mt-2 text-sm text-[var(--color-muted)]">
            New creator proposals for your campaigns will appear here.
          </p>
        </Card>
      )}
      {!applications.error && !applications.isLoading && (
        <div className="mt-5">
          <PaginationControls data={applications.data} page={page} onPageChange={setPage} />
        </div>
      )}
      {decision && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-[rgba(15,27,45,0.55)] p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="application-decision-title"
            className="w-full max-w-lg rounded-[var(--radius-lg)] bg-white p-6 shadow-[var(--shadow-modal)]"
          >
            <h2 id="application-decision-title" className="text-xl font-bold text-[var(--color-ink)]">
              {decision.action === 'accept' ? 'Accept this application?' : 'Reject this application?'}
            </h2>
            <p className="mt-3 text-sm leading-6 text-[var(--color-muted)]">
              {decision.action === 'accept'
                ? 'This creates one collaboration using the creator’s proposed compensation as the agreed amount.'
                : 'The application will remain in the record and cannot be submitted again by this creator.'}
            </p>
            {decision.action === 'reject' && (
              <label className="mt-4 block">
                <span className="mb-2 block text-sm font-semibold text-[var(--color-ink)]">
                  Optional note for the creator
                </span>
                <textarea
                  rows={3}
                  maxLength={1000}
                  value={decisionReason}
                  onChange={(event) => setDecisionReason(event.target.value)}
                  className="w-full rounded-[var(--radius-md)] border border-[var(--color-border)] px-3.5 py-3 text-sm"
                />
              </label>
            )}
            {decisionError && (
              <p role="alert" className="mt-4 text-sm text-[var(--color-danger)]">
                {decisionError}
              </p>
            )}
            <div className="mt-6 flex justify-end gap-3">
              <Button
                variant="secondary"
                onClick={() => setDecision(null)}
                disabled={isDeciding}
              >
                Cancel
              </Button>
              <Button onClick={submitDecision} disabled={isDeciding}>
                {isDeciding
                  ? 'Saving…'
                  : decision.action === 'accept'
                    ? 'Confirm acceptance'
                    : 'Confirm rejection'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
