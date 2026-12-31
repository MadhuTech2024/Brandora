import { Star } from 'lucide-react'
import { useState } from 'react'

import { Card } from '../ui/Card'
import { useAuth } from '../../hooks/useAuth'
import { moderationService } from '../../services/moderationService'
import { getApiErrorMessage } from '../../utils/authHelpers'

function Stars({ rating }) {
  return (
    <div className="flex items-center gap-0.5" aria-label={`${rating || 0} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((value) => (
        <Star
          key={value}
          size={16}
          fill={value <= Math.round(rating || 0) ? '#3478C8' : 'none'}
          className={value <= Math.round(rating || 0) ? 'text-[var(--color-action)]' : 'text-slate-300'}
        />
      ))}
    </div>
  )
}

export function ReputationSection({
  data,
  loading = false,
  error = '',
  page = 1,
  ratingFilter = '',
  onPageChange,
  onRatingFilterChange,
}) {
  const { user } = useAuth()
  const [reportingId, setReportingId] = useState(null)
  const [reportCategory, setReportCategory] = useState('INAPPROPRIATE')
  const [reportDescription, setReportDescription] = useState('')
  const [reportError, setReportError] = useState('')
  const [reportedId, setReportedId] = useState(null)
  const [reportSubmitting, setReportSubmitting] = useState(false)

  if (loading) {
    return <Card className="mt-7 p-5"><p className="text-sm text-[var(--color-muted)]">Loading reputation…</p></Card>
  }
  if (error) {
    return <Card className="mt-7 p-5"><p role="alert" className="text-sm text-[var(--color-danger)]">{error}</p></Card>
  }
  if (!data) return null

  const reputation = data.reputation || {}
  if (!reputation.review_count) {
    return (
      <Card className="mt-7 p-5">
        <h2 className="font-bold text-[var(--color-ink)]">Reputation</h2>
        <p className="mt-2 text-sm text-[var(--color-muted)]">No published reviews yet.</p>
      </Card>
    )
  }

  const submitReport = async (event) => {
    event.preventDefault()
    if (reportSubmitting || reportingId === null) return
    setReportSubmitting(true)
    setReportError('')
    try {
      await moderationService.submitReport({
        target_type: 'REVIEW',
        target_id: reportingId,
        category: reportCategory,
        description: reportDescription,
      })
      setReportedId(reportingId)
      setReportingId(null)
      setReportDescription('')
    } catch (requestError) {
      setReportError(getApiErrorMessage(requestError, 'The report could not be submitted.'))
    } finally {
      setReportSubmitting(false)
    }
  }

  return (
    <Card className="mt-7 p-5 sm:p-6">
      <h2 className="font-bold text-[var(--color-ink)]">Reputation</h2>
      <div className="mt-4 flex flex-wrap items-center gap-4">
        <p className="text-4xl font-bold text-[var(--color-ink)]">{Number(reputation.average_rating).toFixed(1)}</p>
        <div>
          <Stars rating={reputation.average_rating} />
          <p className="mt-1 text-xs text-[var(--color-muted)]">{reputation.review_count} published reviews</p>
        </div>
      </div>
      {reputation.rating_distribution && (
        <div className="mt-5 space-y-2" aria-label="Rating breakdown">
          {[5, 4, 3, 2, 1].map((stars) => (
            <div key={stars} className="grid grid-cols-[28px_1fr_28px] items-center gap-2 text-xs">
              <span>{stars}★</span>
              <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-[var(--color-action)]"
                  style={{
                    width: `${reputation.review_count ? (reputation.rating_distribution[String(stars)] / reputation.review_count) * 100 : 0}%`,
                  }}
                />
              </div>
              <span className="text-right text-[var(--color-muted)]">{reputation.rating_distribution[String(stars)] || 0}</span>
            </div>
          ))}
        </div>
      )}
      {onRatingFilterChange && (
        <label className="mt-5 block max-w-xs text-sm">
          <span className="mb-2 block font-semibold">Filter published reviews by rating</span>
          <select
            aria-label="Filter published reviews by rating"
            value={ratingFilter}
            onChange={(event) => onRatingFilterChange(event.target.value)}
            className="h-10 w-full rounded-[var(--radius-md)] border border-[var(--color-border)] bg-white px-3"
          >
            <option value="">All ratings</option>
            {[5, 4, 3, 2, 1].map((stars) => (
              <option key={stars} value={stars}>{stars} stars</option>
            ))}
          </select>
        </label>
      )}
      {reputation.dimensions && Object.keys(reputation.dimensions).length > 0 && (
        <div className="mt-5 grid gap-2 sm:grid-cols-2">
          {Object.entries(reputation.dimensions).map(([name, value]) => (
            <div key={name} className="flex items-center justify-between rounded-[var(--radius-md)] bg-[var(--color-surface-subtle)] px-3 py-2 text-xs">
              <span className="capitalize text-[var(--color-muted)]">{name.replaceAll('_', ' ')}</span>
              <span className="font-bold text-[var(--color-ink)]">{Number(value).toFixed(1)}</span>
            </div>
          ))}
        </div>
      )}
      {data.results?.length > 0 && (
        <div className="mt-6 space-y-3">
          {data.results.map((review) => (
            <article key={review.id} className="border-t border-[var(--color-border)] pt-4">
              <div className="flex items-start justify-between gap-3">
                <p className="text-sm font-semibold text-[var(--color-ink)]">{review.reviewer_name}</p>
                <Stars rating={review.rating} />
              </div>
              {review.feedback && <p className="mt-2 text-sm leading-6 text-[var(--color-muted)]">{review.feedback}</p>}
              {user && (
                <div className="mt-3">
                  {reportedId === review.id ? (
                    <p role="status" className="text-xs text-[var(--color-success)]">Report submitted for moderator review.</p>
                  ) : reportingId === review.id ? (
                    <form onSubmit={submitReport} className="mt-3 rounded-[var(--radius-md)] bg-[var(--color-surface-subtle)] p-3">
                      {reportError && <p role="alert" className="mb-3 text-xs text-[var(--color-danger)]">{reportError}</p>}
                      <label className="block text-xs">
                        <span className="mb-1.5 block font-semibold">Report category</span>
                        <select
                          value={reportCategory}
                          onChange={(event) => setReportCategory(event.target.value)}
                          className="w-full rounded-[var(--radius-md)] border border-[var(--color-border)] bg-white px-3 py-2"
                        >
                          <option value="INAPPROPRIATE">Inappropriate</option>
                          <option value="HARASSMENT">Harassment</option>
                          <option value="MISLEADING">Misleading</option>
                          <option value="SPAM">Spam</option>
                          <option value="FRAUD">Fraud</option>
                          <option value="OTHER">Other</option>
                        </select>
                      </label>
                      <label className="mt-3 block text-xs">
                        <span className="mb-1.5 block font-semibold">Details (optional)</span>
                        <textarea
                          rows={3}
                          maxLength={2000}
                          value={reportDescription}
                          onChange={(event) => setReportDescription(event.target.value)}
                          className="w-full rounded-[var(--radius-md)] border border-[var(--color-border)] bg-white px-3 py-2"
                        />
                      </label>
                      <div className="mt-3 flex gap-2">
                        <button type="submit" disabled={reportSubmitting} className="rounded-[var(--radius-md)] bg-[var(--color-action)] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">
                          {reportSubmitting ? 'Submitting…' : 'Submit report'}
                        </button>
                        <button
                          type="button"
                          disabled={reportSubmitting}
                          onClick={() => {
                            setReportingId(null)
                            setReportError('')
                          }}
                          className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-white px-3 py-2 text-xs font-semibold disabled:opacity-50"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setReportingId(review.id)
                        setReportCategory('INAPPROPRIATE')
                        setReportDescription('')
                        setReportError('')
                      }}
                      className="text-xs font-semibold text-[var(--color-action)] underline underline-offset-2"
                    >
                      Report review
                    </button>
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
      {!data.results?.length && (
        <p className="mt-5 text-sm text-[var(--color-muted)]">
          {ratingFilter ? 'No published reviews match this rating.' : 'No written feedback on this page.'}
        </p>
      )}
      {(data.next || data.previous) && onPageChange && (
        <div className="mt-6 flex items-center justify-between border-t border-[var(--color-border)] pt-4">
          <button
            type="button"
            onClick={() => onPageChange(page - 1)}
            disabled={!data.previous}
            className="rounded-[var(--radius-md)] border border-[var(--color-border)] px-3 py-2 text-sm font-semibold text-[var(--color-action)] disabled:opacity-40"
          >
            Previous reviews
          </button>
          <span className="text-xs text-[var(--color-muted)]" aria-live="polite">Page {page}</span>
          <button
            type="button"
            onClick={() => onPageChange(page + 1)}
            disabled={!data.next}
            className="rounded-[var(--radius-md)] border border-[var(--color-border)] px-3 py-2 text-sm font-semibold text-[var(--color-action)] disabled:opacity-40"
          >
            Next reviews
          </button>
        </div>
      )}
    </Card>
  )
}
