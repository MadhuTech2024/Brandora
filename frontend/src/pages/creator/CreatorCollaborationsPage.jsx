import { useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { CreatorErrorPanel } from '../../components/creator/CreatorErrorPanel'
import { CreatorLoadingPanel } from '../../components/creator/CreatorLoadingPanel'
import { CreatorStatusBadge } from '../../components/creator/CreatorStatusBadge'
import { Card } from '../../components/ui/Card'
import { PaginationControls } from '../../components/ui/PaginationControls'
import { Select } from '../../components/ui/Select'
import { useCreatorResource } from '../../hooks/useCreatorResource'
import { creatorService } from '../../services/creatorService'
import { messagingService } from '../../services/messagingService'
import { getApiErrorMessage } from '../../utils/authHelpers'

export function CreatorCollaborationsPage() {
  const navigate = useNavigate()
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [messageError, setMessageError] = useState('')
  const [startingConversation, setStartingConversation] = useState(null)
  const resource = useCreatorResource(
    (signal) =>
      creatorService.getRequests(
        {
          status: status || undefined,
          active: status ? undefined : 'true',
          page,
        },
        { signal },
      ),
    [status, page],
  )
  const items = creatorService.listData({ data: resource.data })

  const openConversation = async (item) => {
    if (startingConversation) return
    setStartingConversation(item.id)
    setMessageError('')
    try {
      const conversation = await messagingService.createConversation({
        collaboration_id: item.id,
      })
      navigate(`/creator/messages/${conversation.id}`)
    } catch (error) {
      setMessageError(getApiErrorMessage(error, 'A conversation could not be opened.'))
    } finally {
      setStartingConversation(null)
    }
  }

  if (resource.error) return <CreatorErrorPanel message={resource.error} onRetry={resource.reload} />

  return (
    <div className="mx-auto max-w-6xl">
      <div>
        <p className="text-sm font-semibold text-[var(--color-accent)]">Active work</p>
        <h2 className="mt-2 text-3xl font-bold text-[var(--color-ink)]">My collaborations</h2>
        <p className="mt-2 text-sm text-[var(--color-muted)]">Track accepted campaign work and its current status.</p>
      </div>
      <div className="mt-7 max-w-xs">
        <Select id="collaboration-status" label="Status" value={status} onChange={(event) => {
          setStatus(event.target.value)
          setPage(1)
        }}>
          <option value="">All active collaborations</option>
          <option value="ACCEPTED">Accepted</option>
          <option value="IN_PROGRESS">In progress</option>
          <option value="SUBMITTED">Submitted</option>
          <option value="REVISION_REQUESTED">Revision requested</option>
          <option value="COMPLETED">Completed</option>
        </Select>
      </div>
      {messageError && (
        <p role="alert" className="mt-5 text-sm text-[var(--color-danger)]">{messageError}</p>
      )}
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
                {item.status === 'COMPLETED' && (
                  <div className="mt-5 rounded-[var(--radius-md)] bg-[var(--color-surface-subtle)] p-4">
                    <p role="status" className="text-sm font-semibold text-[var(--color-ink)]">
                      {item.review_eligibility === 'ELIGIBLE'
                        ? 'Eligible to review this collaboration'
                        : item.review_eligibility === 'SUBMITTED'
                          ? 'Your review has been submitted'
                          : 'Review eligibility is unavailable'}
                    </p>
                    <button
                      type="button"
                      onClick={() => navigate(`/creator/reviews?collaboration=${item.id}`)}
                      className="mt-3 h-10 w-full rounded-[var(--radius-md)] border border-[var(--color-border)] bg-white text-sm font-semibold text-[var(--color-action)]"
                    >
                      {item.review_eligibility === 'ELIGIBLE' ? 'Write review' : 'View reviews'}
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => openConversation(item)}
                  disabled={startingConversation === item.id}
                  className="mt-5 h-10 w-full rounded-[var(--radius-md)] border border-[var(--color-border)] bg-white text-sm font-semibold text-[var(--color-action)] disabled:opacity-50"
                >
                  {startingConversation === item.id ? 'Opening…' : 'Message advertiser'}
                </button>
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
      {!resource.error && !resource.isLoading && (
        <PaginationControls data={resource.data} page={page} onPageChange={setPage} />
      )}
    </div>
  )
}
