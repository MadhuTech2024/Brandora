import { useState } from 'react'

import { CreatorErrorPanel } from '../../components/creator/CreatorErrorPanel'
import { CreatorLoadingPanel } from '../../components/creator/CreatorLoadingPanel'
import { CreatorStatusBadge } from '../../components/creator/CreatorStatusBadge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import { PaginationControls } from '../../components/ui/PaginationControls'
import { Select } from '../../components/ui/Select'
import { useCreatorResource } from '../../hooks/useCreatorResource'
import { creatorService } from '../../services/creatorService'
import { getApiErrorMessage } from '../../utils/authHelpers'

export function CreatorDeliverablesPage() {
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [submitting, setSubmitting] = useState(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [contentUrl, setContentUrl] = useState('')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState('')
  const resource = useCreatorResource(
    (signal) =>
      creatorService.getDeliverables(
        { status: status || undefined, page },
        { signal },
      ),
    [status, page],
  )
  const items = creatorService.listData({ data: resource.data })

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    setIsSubmitting(true)
    try {
      await creatorService.submitDeliverable(submitting.id, {
        content_url: contentUrl,
        notes,
      })
      setSubmitting(null)
      setContentUrl('')
      setNotes('')
      if (page === 1) {
        await resource.reload()
      } else {
        setPage(1)
      }
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'The submission could not be saved.'))
    } finally {
      setIsSubmitting(false)
    }
  }

  if (resource.error) return <CreatorErrorPanel message={resource.error} onRetry={resource.reload} />

  return (
    <div className="mx-auto max-w-6xl">
      <div>
        <p className="text-sm font-semibold text-[var(--color-accent)]">Creative work</p>
        <h2 className="mt-2 text-3xl font-bold text-[var(--color-ink)]">Deliverables</h2>
        <p className="mt-2 text-sm text-[var(--color-muted)]">Submit work and respond to advertiser feedback.</p>
      </div>
      <div className="mt-7 max-w-xs">
        <Select id="creator-deliverable-status" label="Status" value={status} onChange={(event) => {
          setStatus(event.target.value)
          setPage(1)
        }}>
          <option value="">All deliverables</option>
          <option value="DRAFT">Draft</option>
          <option value="SUBMITTED">Submitted</option>
          <option value="RESUBMITTED">Resubmitted</option>
          <option value="REVISION_REQUESTED">Revision requested</option>
          <option value="APPROVED">Approved</option>
          <option value="REJECTED">Rejected</option>
        </Select>
      </div>
      <div className="mt-5">
        {resource.isLoading ? (
          <CreatorLoadingPanel rows={4} />
        ) : items.length ? (
          <div className="space-y-4">
            {items.map((item) => (
              <Card key={item.id} className="p-5">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="flex items-center gap-3">
                      <h3 className="font-bold text-[var(--color-ink)]">{item.title}</h3>
                      <CreatorStatusBadge status={item.status} />
                    </div>
                    <p className="mt-1 text-sm text-[var(--color-muted)]">{item.campaign_title} · {item.deliverable_type}</p>
                    {item.review_notes && (
                      <p className="mt-4 rounded-[var(--radius-md)] bg-[var(--color-warning-soft)] p-3 text-sm text-[var(--color-muted)]">
                        Advertiser feedback: {item.review_notes}
                      </p>
                    )}
                  </div>
                  {!resource.error && !resource.isLoading && (
                    <PaginationControls data={resource.data} page={page} onPageChange={setPage} />
                  )}
                  {(item.status === 'DRAFT' || item.status === 'REVISION_REQUESTED') && (
                    <Button onClick={() => {
                      setError('')
                      setSubmitting(item)
                      setContentUrl(item.content_url || '')
                      setNotes(item.notes || '')
                    }}>
                      {item.status === 'REVISION_REQUESTED' ? 'Resubmit revision' : 'Submit work'}
                    </Button>
                  )}
                </div>
              </Card>
            ))}
          </div>
        ) : (
          <div className="rounded-[var(--radius-lg)] border border-dashed border-[var(--color-border)] bg-white p-10 text-center">
            <h3 className="font-bold text-[var(--color-ink)]">No deliverables in this view</h3>
            <p className="mt-2 text-sm text-[var(--color-muted)]">Assigned work will appear here.</p>
          </div>
        )}
      </div>

      {submitting && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-[rgba(15,27,45,0.55)] p-4">
          <form onSubmit={submit} className="w-full max-w-lg rounded-[var(--radius-lg)] bg-white p-6 shadow-[var(--shadow-modal)]">
            <h3 className="text-xl font-bold text-[var(--color-ink)]">{submitting.status === 'REVISION_REQUESTED' ? 'Resubmit' : 'Submit'} {submitting.title}</h3>
            {error && <p role="alert" className="mt-4 text-sm text-[var(--color-danger)]">{error}</p>}
            <div className="mt-5 space-y-4">
              <Input id="deliverable-url" label="Content URL" type="url" value={contentUrl} onChange={(event) => setContentUrl(event.target.value)} required />
              <label>
                <span className="mb-2 block text-sm font-semibold">Submission note</span>
                <textarea rows={4} value={notes} onChange={(event) => setNotes(event.target.value)} className="w-full rounded-[var(--radius-md)] border border-[var(--color-border)] px-3.5 py-3 text-sm" />
              </label>
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <Button type="button" variant="secondary" onClick={() => setSubmitting(null)} disabled={isSubmitting}>Cancel</Button>
              <Button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Submitting…' : 'Submit'}</Button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
