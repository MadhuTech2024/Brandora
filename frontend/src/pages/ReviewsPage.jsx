import { useEffect, useState } from 'react'
import { useRef } from 'react'
import { useSearchParams } from 'react-router-dom'

import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { useAuth } from '../hooks/useAuth'
import { reviewService } from '../services/reviewService'
import { getApiErrorMessage } from '../utils/authHelpers'

const creatorDimensions = [
  ['communication', 'Communication'],
  ['payment_experience', 'Payment experience'],
  ['brief_clarity', 'Brief clarity'],
  ['professionalism', 'Professionalism'],
]
const advertiserDimensions = [
  ['content_quality', 'Content quality'],
  ['creativity', 'Creativity'],
  ['communication', 'Communication'],
  ['reliability', 'Reliability and timeliness'],
  ['professionalism', 'Professionalism'],
]

export function ReviewsPage() {
  const { user } = useAuth()
  const [searchParams] = useSearchParams()
  const requestedCollaboration = searchParams.get('collaboration')
  const submittingRef = useRef(false)
  const [eligibility, setEligibility] = useState([])
  const [submitted, setSubmitted] = useState([])
  const [received, setReceived] = useState([])
  const [selected, setSelected] = useState(null)
  const [rating, setRating] = useState(5)
  const [feedback, setFeedback] = useState('')
  const [dimensions, setDimensions] = useState({})
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const isCreator = user?.role === 'CREATOR'
  const dimensionOptions = isCreator ? creatorDimensions : advertiserDimensions

  const load = async () => {
    try {
      const [eligibleData, submittedData, receivedData] = await Promise.all([
        reviewService.getEligibility(),
        reviewService.getSubmitted(),
        reviewService.getReceived(),
      ])
      setEligibility(eligibleData.results || [])
      setSubmitted(submittedData.results || [])
      setReceived(receivedData.results || [])
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Reviews could not be loaded.'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    Promise.all([
      reviewService.getEligibility(),
      reviewService.getSubmitted(),
      reviewService.getReceived(),
    ])
      .then(([eligibleData, submittedData, receivedData]) => {
        if (!active) return
        const eligible = eligibleData.results || []
        setEligibility(eligible)
        setSubmitted(submittedData.results || [])
        setReceived(receivedData.results || [])
        const requested = eligible.find(
          (item) => String(item.collaboration) === requestedCollaboration,
        )
        if (requested) {
          setSelected(requested)
          setRating(5)
          setFeedback('')
          setDimensions({})
        }
      })
      .catch((requestError) => {
        if (active) setError(getApiErrorMessage(requestError, 'Reviews could not be loaded.'))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [requestedCollaboration])

  const openReview = (item) => {
    setSelected(item)
    setRating(5)
    setFeedback('')
    setDimensions({})
    setError('')
    setSuccess('')
  }

  const submit = async (event) => {
    event.preventDefault()
    if (submittingRef.current || !selected) return
    submittingRef.current = true
    setSubmitting(true)
    setError('')
    setSuccess('')
    try {
      const result = await reviewService.submit({
        collaboration: selected.collaboration,
        rating,
        feedback,
        dimensions,
      })
      setSuccess(
        result.visibility === 'published'
          ? 'Review submitted and published.'
          : 'Review submitted. It will publish after both parties submit.',
      )
      setSelected(null)
      await load()
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'The review could not be submitted.'))
    } finally {
      submittingRef.current = false
      setSubmitting(false)
    }
  }

  return (
    <div className="mx-auto max-w-6xl">
      <p className="text-sm font-semibold text-[var(--color-accent)]">Reputation</p>
      <h2 className="mt-2 text-3xl font-bold text-[var(--color-ink)]">Reviews</h2>
      {error && <p role="alert" className="mt-5 text-sm text-[var(--color-danger)]">{error}</p>}
      {success && <p role="status" className="mt-5 text-sm font-semibold text-[var(--color-success)]">{success}</p>}
      {loading ? (
        <Card className="mt-7 p-8 text-center text-sm text-[var(--color-muted)]">Loading reviews…</Card>
      ) : (
        <>
          <Card className="mt-7 p-5 sm:p-6">
            <h3 className="font-bold text-[var(--color-ink)]">Completed collaborations eligible for review</h3>
            {eligibility.length ? (
              <div className="mt-4 grid gap-3 md:grid-cols-2">
                {eligibility.map((item) => (
                  <div key={item.collaboration} className="rounded-[var(--radius-md)] border border-[var(--color-border)] p-4">
                    <p className="font-semibold text-[var(--color-ink)]">{item.campaign_title}</p>
                    <p className="mt-1 text-sm text-[var(--color-muted)]">{item.other_party_name}</p>
                    <p className="mt-2 text-xs text-[var(--color-muted)]">Completed collaboration · eligible to review</p>
                    <Button type="button" className="mt-4" onClick={() => openReview(item)}>Write review</Button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-3 text-sm text-[var(--color-muted)]">No completed collaborations need a review.</p>
            )}
          </Card>

          {selected && (
            <Card className="mt-7 p-5 sm:p-6">
              <h3 className="font-bold text-[var(--color-ink)]">Review {selected.other_party_name}</h3>
              <form onSubmit={submit} className="mt-5">
                <fieldset>
                  <legend className="text-sm font-semibold">Overall rating</legend>
                  <div className="mt-3 flex gap-2">
                    {[1, 2, 3, 4, 5].map((value) => (
                      <button
                        key={value}
                        type="button"
                        aria-label={`${value} stars`}
                        aria-pressed={rating === value}
                        onClick={() => setRating(value)}
                        className={`h-10 w-10 rounded-full border text-sm font-bold ${rating >= value ? 'border-[var(--color-action)] bg-[var(--color-action-soft)] text-[var(--color-action)]' : 'border-[var(--color-border)] text-[var(--color-muted)]'}`}
                      >
                        {value}
                      </button>
                    ))}
                  </div>
                </fieldset>
                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  {dimensionOptions.map(([key, label]) => (
                    <label key={key} className="text-sm">
                      <span className="mb-2 block font-semibold">{label}</span>
                      <select
                        value={dimensions[key] ?? ''}
                        onChange={(event) => setDimensions((current) => {
                          const next = { ...current }
                          if (event.target.value) next[key] = Number(event.target.value)
                          else delete next[key]
                          return next
                        })}
                        className="w-full rounded-[var(--radius-md)] border border-[var(--color-border)] px-3 py-2.5"
                      >
                        <option value="">Not rated (optional)</option>
                        {[1, 2, 3, 4, 5].map((value) => <option key={value} value={value}>{value}</option>)}
                      </select>
                    </label>
                  ))}
                </div>
                <label className="mt-5 block" htmlFor="review-feedback">
                  <span className="mb-2 block text-sm font-semibold">Written feedback (optional)</span>
                  <textarea
                    id="review-feedback"
                    aria-label="Written feedback (optional)"
                    rows={5}
                    maxLength={1000}
                    value={feedback}
                    onChange={(event) => setFeedback(event.target.value)}
                    className="w-full rounded-[var(--radius-md)] border border-[var(--color-border)] px-3.5 py-3 text-sm"
                  />
                  <span className="mt-1 block text-right text-xs text-[var(--color-muted)]">{feedback.length}/1000</span>
                </label>
                <div className="mt-5 flex gap-3">
                  <Button type="submit" disabled={submitting}>{submitting ? 'Submitting…' : 'Submit review'}</Button>
                  <Button type="button" variant="secondary" onClick={() => setSelected(null)} disabled={submitting}>Cancel</Button>
                </div>
              </form>
            </Card>
          )}

          <div className="mt-7 grid gap-5 lg:grid-cols-2">
            <Card className="p-5">
              <h3 className="font-bold text-[var(--color-ink)]">Submitted reviews</h3>
              {submitted.length ? submitted.map((item) => (
                <article key={item.id} className="mt-4 border-t border-[var(--color-border)] pt-4">
                  <p className="text-sm font-semibold">{item.rating}/5 · {item.moderation_status}</p>
                  {item.feedback && <p className="mt-2 text-sm text-[var(--color-muted)]">{item.feedback}</p>}
                </article>
              )) : <p className="mt-3 text-sm text-[var(--color-muted)]">No submitted reviews.</p>}
            </Card>
            <Card className="p-5">
              <h3 className="font-bold text-[var(--color-ink)]">Received reviews</h3>
              {received.length ? received.map((item) => (
                <article key={item.id} className="mt-4 border-t border-[var(--color-border)] pt-4">
                  <p className="text-sm font-semibold">{item.rating}/5 · {item.moderation_status}</p>
                  {item.feedback && <p className="mt-2 text-sm text-[var(--color-muted)]">{item.feedback}</p>}
                </article>
              )              ) : <p className="mt-3 text-sm text-[var(--color-muted)]">No published reviews received.</p>}
            </Card>
          </div>
        </>
      )}
    </div>
  )
}
