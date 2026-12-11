import { useState } from 'react'

import { CreatorErrorPanel } from '../../components/creator/CreatorErrorPanel'
import { CreatorLoadingPanel } from '../../components/creator/CreatorLoadingPanel'
import { CreatorStatusBadge } from '../../components/creator/CreatorStatusBadge'
import { Card } from '../../components/ui/Card'
import { Select } from '../../components/ui/Select'
import { useCreatorResource } from '../../hooks/useCreatorResource'
import { creatorService } from '../../services/creatorService'

export function CreatorCollaborationsPage() {
  const [status, setStatus] = useState('')
  const resource = useCreatorResource(
    () => creatorService.getRequests({ status: status || undefined }),
    [status],
  )
  const items = creatorService.listData({ data: resource.data }).filter(
    (item) => item.status !== 'PENDING' && item.status !== 'REJECTED',
  )

  if (resource.error) return <CreatorErrorPanel message={resource.error} onRetry={resource.reload} />

  return (
    <div className="mx-auto max-w-6xl">
      <div>
        <p className="text-sm font-semibold text-[var(--color-accent)]">Active work</p>
        <h2 className="mt-2 text-3xl font-bold text-[var(--color-ink)]">My collaborations</h2>
        <p className="mt-2 text-sm text-[var(--color-muted)]">Track accepted campaign work and its current status.</p>
      </div>
      <div className="mt-7 max-w-xs">
        <Select id="collaboration-status" label="Status" value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="">All active collaborations</option>
          <option value="ACCEPTED">Accepted</option>
          <option value="IN_PROGRESS">In progress</option>
          <option value="SUBMITTED">Submitted</option>
          <option value="REVISION_REQUESTED">Revision requested</option>
          <option value="COMPLETED">Completed</option>
        </Select>
      </div>
      <div className="mt-5">
        {resource.isLoading ? (
          <CreatorLoadingPanel rows={4} />
        ) : items.length ? (
          <div className="grid gap-5 lg:grid-cols-2">
            {items.map((item) => (
              <Card key={item.id} className="p-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="font-bold text-[var(--color-ink)]">{item.campaign_title}</h3>
                    <p className="mt-1 text-sm text-[var(--color-muted)]">{item.advertiser_name}</p>
                  </div>
                  <CreatorStatusBadge status={item.status} />
                </div>
                <p className="mt-4 text-sm leading-6 text-[var(--color-muted)]">{item.campaign_description}</p>
                <dl className="mt-5 grid gap-4 border-t border-[var(--color-border)] pt-5 sm:grid-cols-2">
                  <div><dt className="text-xs text-[var(--color-muted)]">Deliverables</dt><dd className="mt-1 text-sm font-semibold">{item.proposed_deliverables}</dd></div>
                  <div><dt className="text-xs text-[var(--color-muted)]">Campaign deadline</dt><dd className="mt-1 text-sm font-semibold">{item.campaign_end_date}</dd></div>
                  <div><dt className="text-xs text-[var(--color-muted)]">Platforms</dt><dd className="mt-1 text-sm font-semibold">{item.campaign_platforms.join(', ')}</dd></div>
                  <div><dt className="text-xs text-[var(--color-muted)]">Proposed compensation</dt><dd className="mt-1 text-sm font-semibold">{item.budget ? `$${Number(item.budget).toLocaleString()}` : 'Not provided'}</dd></div>
                </dl>
              </Card>
            ))}
          </div>
        ) : (
          <div className="rounded-[var(--radius-lg)] border border-dashed border-[var(--color-border)] bg-white p-10 text-center">
            <h3 className="font-bold text-[var(--color-ink)]">No active collaborations</h3>
            <p className="mt-2 text-sm text-[var(--color-muted)]">Accepted invitations will appear here.</p>
          </div>
        )}
      </div>
    </div>
  )
}
