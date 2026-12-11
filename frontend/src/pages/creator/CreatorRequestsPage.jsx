import { useState } from 'react'

import { CreatorErrorPanel } from '../../components/creator/CreatorErrorPanel'
import { CreatorLoadingPanel } from '../../components/creator/CreatorLoadingPanel'
import { CreatorStatusBadge } from '../../components/creator/CreatorStatusBadge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Select } from '../../components/ui/Select'
import { useCreatorResource } from '../../hooks/useCreatorResource'
import { creatorService } from '../../services/creatorService'

export function CreatorRequestsPage() {
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const resource = useCreatorResource(
    () => creatorService.getRequests({ status: status || undefined }),
    [status],
  )
  const requests = creatorService.listData({ data: resource.data })

  const respond = async (request, decision) => {
    setError('')
    try {
      await creatorService.respondToRequest(request.id, decision)
      resource.reload()
    } catch (requestError) {
      setError(requestError.response?.data?.detail || 'The invitation could not be updated.')
    }
  }

  if (resource.error) return <CreatorErrorPanel message={resource.error} onRetry={resource.reload} />

  return (
    <div className="mx-auto max-w-6xl">
      <div>
        <p className="text-sm font-semibold text-[var(--color-accent)]">Incoming opportunities</p>
        <h2 className="mt-2 text-3xl font-bold text-[var(--color-ink)]">Collaboration requests</h2>
        <p className="mt-2 text-sm text-[var(--color-muted)]">Review campaign requirements and respond to invitations.</p>
      </div>
      <div className="mt-7 max-w-xs">
        <Select id="creator-request-status" label="Status" value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="">All requests</option>
          <option value="PENDING">Pending</option>
          <option value="ACCEPTED">Accepted</option>
          <option value="REJECTED">Rejected</option>
          <option value="IN_PROGRESS">In progress</option>
          <option value="COMPLETED">Completed</option>
        </Select>
      </div>
      {error && <p role="alert" className="mt-5 text-sm text-[var(--color-danger)]">{error}</p>}
      <div className="mt-5">
        {resource.isLoading ? (
          <CreatorLoadingPanel rows={4} />
        ) : requests.length ? (
          <div className="space-y-4">
            {requests.map((request) => (
              <Card key={request.id} className="p-5">
                <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-3">
                      <h3 className="font-bold text-[var(--color-ink)]">{request.campaign_title}</h3>
                      <CreatorStatusBadge status={request.status} />
                    </div>
                    <p className="mt-1 text-sm text-[var(--color-muted)]">{request.advertiser_name}</p>
                    <p className="mt-4 text-sm leading-6 text-[var(--color-muted)]">{request.campaign_description}</p>
                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                      <div><p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-muted)]">Deliverables</p><p className="mt-1 text-sm text-[var(--color-ink)]">{request.proposed_deliverables}</p></div>
                      <div><p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-muted)]">Campaign deadline</p><p className="mt-1 text-sm text-[var(--color-ink)]">{request.campaign_end_date}</p></div>
                    </div>
                    {request.message && <p className="mt-4 rounded-[var(--radius-md)] bg-[var(--color-brand-soft)] p-3 text-sm text-[var(--color-muted)]">{request.message}</p>}
                  </div>
                  <div className="shrink-0 text-left sm:text-right">
                    <p className="text-sm font-bold text-[var(--color-ink)]">{request.budget ? `$${Number(request.budget).toLocaleString()} proposed` : 'Compensation not provided'}</p>
                    <p className="mt-1 text-xs text-[var(--color-muted)]">{new Date(request.created_at).toLocaleDateString()}</p>
                  </div>
                </div>
                {request.status === 'PENDING' && (
                  <div className="mt-5 flex flex-col gap-3 border-t border-[var(--color-border)] pt-5 sm:flex-row sm:justify-end">
                    <Button variant="secondary" onClick={() => respond(request, 'REJECTED')}>Reject request</Button>
                    <Button onClick={() => respond(request, 'ACCEPTED')}>Accept request</Button>
                  </div>
                )}
              </Card>
            ))}
          </div>
        ) : (
          <div className="mt-5 rounded-[var(--radius-lg)] border border-dashed border-[var(--color-border)] bg-white p-10 text-center">
            <h3 className="font-bold text-[var(--color-ink)]">No requests match this view</h3>
            <p className="mt-2 text-sm text-[var(--color-muted)]">New advertiser invitations will appear here.</p>
          </div>
        )}
      </div>
    </div>
  )
}
