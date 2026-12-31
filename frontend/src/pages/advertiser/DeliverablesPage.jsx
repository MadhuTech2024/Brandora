import { FileCheck2 } from 'lucide-react'
import { useState } from 'react'

import { AdvertiserEmptyState } from '../../components/advertiser/AdvertiserEmptyState'
import { ErrorPanel } from '../../components/advertiser/ErrorPanel'
import { LoadingPanel } from '../../components/advertiser/LoadingPanel'
import { StatusBadge } from '../../components/advertiser/StatusBadge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { PaginationControls } from '../../components/ui/PaginationControls'
import { Select } from '../../components/ui/Select'
import { useAdvertiserResource } from '../../hooks/useAdvertiserResource'
import { advertiserService } from '../../services/advertiserService'
import { getApiErrorMessage } from '../../utils/authHelpers'

export function DeliverablesPage() {
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [reviewing, setReviewing] = useState(null)
  const [reviewStatus, setReviewStatus] = useState('APPROVED')
  const [reviewNotes, setReviewNotes] = useState('')
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const resource = useAdvertiserResource(
    (signal) =>
      advertiserService.getDeliverables(
        { status: status || undefined, page },
        { signal },
      ),
    [status, page],
  )
  const items = advertiserService.listData({ data: resource.data })

  const submitReview = async (event) => {
    event.preventDefault()
    setError('')
    setIsSubmitting(true)
    try {
      await advertiserService.reviewDeliverable(reviewing.id, {
        status: reviewStatus,
        review_notes: reviewNotes,
      })
      setReviewing(null)
      setReviewNotes('')
      if (page === 1) {
        await resource.reload()
      } else {
        setPage(1)
      }
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'The review could not be saved.'))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="mx-auto max-w-6xl">
      <div>
        <p className="text-sm font-semibold text-[var(--color-action)]">Submission review</p>
        <h2 className="mt-2 text-3xl font-bold text-[var(--color-ink)]">Deliverables</h2>
        <p className="mt-2 text-sm text-[var(--color-muted)]">Review submitted work and provide clear feedback.</p>
      </div>
      <div className="mt-7 max-w-xs">
        <Select id="deliverable-status" label="Review status" value={status} onChange={(event) => {
          setStatus(event.target.value)
          setPage(1)
        }}>
          <option value="">All deliverables</option>
          <option value="RESUBMITTED">Resubmitted</option>
          <option value="SUBMITTED">Submitted</option>
          <option value="APPROVED">Approved</option>
          <option value="REVISION_REQUESTED">Revision requested</option>
          <option value="REJECTED">Rejected</option>
        </Select>
      </div>
      <div className="mt-5">
        {resource.error ? (
          <ErrorPanel message={resource.error} onRetry={resource.reload} />
        ) : resource.isLoading ? (
          <LoadingPanel rows={4} />
        ) : items.length ? (
          <div className="space-y-4">
            {items.map((item) => (
              <Card key={item.id} className="p-5">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="flex items-center gap-3">
                      <h3 className="font-bold text-[var(--color-ink)]">{item.title}</h3>
                      <StatusBadge status={item.status} />
                    </div>
                    <p className="mt-1 text-sm text-[var(--color-muted)]">{item.campaign_title} · {item.creator_name}</p>
                    <p className="mt-3 text-xs text-[var(--color-muted)]">{item.deliverable_type}{item.submitted_at && ` · Submitted ${new Date(item.submitted_at).toLocaleDateString()}`}</p>
                    {item.review_notes && <p className="mt-3 text-sm text-[var(--color-muted)]">Review: {item.review_notes}</p>}
                  </div>
                  <div className="flex gap-2">
                    {item.content_url && <a href={item.content_url} target="_blank" rel="noreferrer" className="inline-flex h-11 items-center rounded-[var(--radius-md)] border border-[var(--color-border)] px-4 text-sm font-semibold text-[var(--color-ink)]">View submission</a>}
                    {(item.status === 'SUBMITTED' || item.status === 'RESUBMITTED') && <Button onClick={() => {
                      setError('')
                      setReviewing(item)
                    }}>Review</Button>}
                  </div>
                </div>
              </Card>
            ))}
          </div>
        ) : (
          <AdvertiserEmptyState icon={FileCheck2} title="No deliverables to review" description="Submitted content will appear here when creators provide deliverables." />
        )}
      </div>
      {!resource.error && !resource.isLoading && (
        <PaginationControls data={resource.data} page={page} onPageChange={setPage} />
      )}

      {reviewing && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-[rgba(15,27,45,0.55)] p-4">
          <form onSubmit={submitReview} className="w-full max-w-lg rounded-[var(--radius-lg)] bg-white p-6 shadow-[var(--shadow-modal)]">
            <h3 className="text-xl font-bold text-[var(--color-ink)]">Review {reviewing.title}</h3>
            {error && <p role="alert" className="mt-4 text-sm text-[var(--color-danger)]">{error}</p>}
            <div className="mt-5 space-y-4">
              <Select id="review-status" label="Decision" value={reviewStatus} onChange={(event) => setReviewStatus(event.target.value)}>
                <option value="APPROVED">Approve</option>
                <option value="REVISION_REQUESTED">Request revision</option>
                <option value="REJECTED">Reject</option>
              </Select>
              <label>
                <span className="mb-2 block text-sm font-semibold">Review notes</span>
                <textarea required={reviewStatus !== 'APPROVED'} rows={4} value={reviewNotes} onChange={(event) => setReviewNotes(event.target.value)} className="w-full rounded-[var(--radius-md)] border border-[var(--color-border)] px-3.5 py-3 text-sm" />
              </label>
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <Button type="button" variant="secondary" onClick={() => setReviewing(null)} disabled={isSubmitting}>Cancel</Button>
              <Button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Submitting…' : 'Submit review'}</Button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
