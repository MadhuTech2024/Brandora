import { useState } from 'react'
import { Link } from 'react-router-dom'

import { CreatorErrorPanel } from '../../components/creator/CreatorErrorPanel'
import { CreatorLoadingPanel } from '../../components/creator/CreatorLoadingPanel'
import { CreatorStatusBadge } from '../../components/creator/CreatorStatusBadge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { PaginationControls } from '../../components/ui/PaginationControls'
import { Select } from '../../components/ui/Select'
import { useCreatorResource } from '../../hooks/useCreatorResource'
import { creatorService } from '../../services/creatorService'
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

export function CreatorApplicationsPage() {
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [actionError, setActionError] = useState('')
  const [withdrawing, setWithdrawing] = useState(null)
  const resource = useCreatorResource(
    (signal) =>
      creatorService.getMyApplications(
        { status: status || undefined, page },
        { signal },
      ),
    [status, page],
  )
  const applications = creatorService.listData({ data: resource.data })

  const withdraw = async (application) => {
    if (withdrawing) return
    setWithdrawing(application.id)
    setActionError('')
    try {
      await creatorService.withdrawCampaignApplication(application.id)
      await resource.reload()
    } catch (error) {
      setActionError(
        getApiErrorMessage(error, 'The application could not be withdrawn.'),
      )
    } finally {
      setWithdrawing(null)
    }
  }

  if (resource.error) {
    return <CreatorErrorPanel message={resource.error} onRetry={resource.reload} />
  }

  return (
    <div className="mx-auto max-w-6xl">
      <p className="text-sm font-semibold text-[var(--color-accent)]">Campaign applications</p>
      <h1 className="mt-2 text-3xl font-bold text-[var(--color-ink)]">My applications</h1>
      <p className="mt-2 text-sm text-[var(--color-muted)]">
        Track organization decisions and the collaboration created from an accepted application.
      </p>
      <div className="mt-6 max-w-xs">
        <Select
          id="creator-application-status"
          label="Filter status"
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
      </div>
      {actionError && (
        <p role="alert" className="mt-4 text-sm text-[var(--color-danger)]">
          {actionError}
        </p>
      )}
      <div className="mt-5 space-y-4">
        {resource.isLoading ? (
          <CreatorLoadingPanel rows={4} />
        ) : applications.length ? (
          applications.map((application) => (
            <Card key={application.id} className="p-5 sm:p-6">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <h2 className="text-lg font-bold text-[var(--color-ink)]">
                    {application.campaign_title}
                  </h2>
                  <p className="mt-1 text-sm text-[var(--color-muted)]">
                    {application.advertiser_name} · Submitted{' '}
                    {new Date(application.created_at).toLocaleDateString()}
                  </p>
                </div>
                <CreatorStatusBadge status={application.status} />
              </div>
              <p className="mt-4 whitespace-pre-line text-sm leading-6 text-[var(--color-muted)]">
                {application.proposal_message}
              </p>
              <p className="mt-3 text-sm font-semibold text-[var(--color-ink)]">
                {application.status === 'ACCEPTED' ? 'Agreed compensation: ' : 'Proposed compensation: '}
                {formatCompensation(application.proposed_compensation)}
              </p>
              {application.decision_reason && (
                <p className="mt-3 rounded-[var(--radius-md)] bg-[var(--color-surface-subtle)] p-3 text-sm text-[var(--color-muted)]">
                  Organization note: {application.decision_reason}
                </p>
              )}
              {application.portfolio_references?.length > 0 && (
                <div className="mt-4">
                  <h3 className="text-sm font-semibold text-[var(--color-ink)]">
                    Shared portfolio references
                  </h3>
                  <ul className="mt-2 list-inside list-disc text-sm text-[var(--color-muted)]">
                    {application.portfolio_references.map((item) => (
                      <li key={item.id}>{item.title}</li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="mt-5 flex flex-wrap gap-3">
                <Button
                  as={Link}
                  to={`/campaigns/${application.campaign_id}`}
                  variant="secondary"
                  size="sm"
                >
                  View campaign
                </Button>
                {application.status === 'ACCEPTED' && application.resulting_collaboration_id && (
                  <Button as={Link} to="/creator/collaborations" size="sm">
                    Open collaboration
                  </Button>
                )}
                {application.status === 'PENDING' && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => withdraw(application)}
                    disabled={Boolean(withdrawing)}
                  >
                    {withdrawing === application.id ? 'Withdrawing…' : 'Withdraw application'}
                  </Button>
                )}
              </div>
              {application.history?.length > 0 && (
                <details className="mt-4 border-t border-[var(--color-border)] pt-3">
                  <summary className="cursor-pointer text-sm font-semibold text-[var(--color-action)]">
                    Application history
                  </summary>
                  <ol className="mt-2 space-y-1 text-sm text-[var(--color-muted)]">
                    {application.history.map((entry) => (
                      <li key={`${entry.new_status}-${entry.created_at}`}>
                        {entry.new_status} · {new Date(entry.created_at).toLocaleString()}
                      </li>
                    ))}
                  </ol>
                </details>
              )}
            </Card>
          ))
        ) : (
          <Card className="p-8 text-center">
            <h2 className="font-bold text-[var(--color-ink)]">No applications found</h2>
            <p className="mt-2 text-sm text-[var(--color-muted)]">
              Applications you submit to published campaigns will appear here.
            </p>
            <Button as={Link} to="/creator/opportunities" className="mt-4">
              Discover campaigns
            </Button>
          </Card>
        )}
      </div>
      {!resource.error && !resource.isLoading && (
        <div className="mt-5">
          <PaginationControls data={resource.data} page={page} onPageChange={setPage} />
        </div>
      )}
    </div>
  )
}
