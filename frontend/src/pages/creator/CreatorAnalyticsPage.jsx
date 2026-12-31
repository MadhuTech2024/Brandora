import { BarChart3, BriefcaseBusiness, CircleDollarSign, Star } from 'lucide-react'
import { useEffect, useState } from 'react'

import { Card } from '../../components/ui/Card'
import { analyticsService } from '../../services/analyticsService'
import { getApiErrorMessage } from '../../utils/authHelpers'

export function CreatorAnalyticsPage() {
  const [period, setPeriod] = useState('30d')
  const [overview, setOverview] = useState(null)
  const [earnings, setEarnings] = useState(null)
  const [collaborations, setCollaborations] = useState(null)
  const [reviews, setReviews] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = async (selectedPeriod = period) => {
    setLoading(true)
    setError('')
    try {
      const [overviewData, earningsData, collaborationData, reviewData] = await Promise.all([
        analyticsService.creatorOverview({ period: selectedPeriod }),
        analyticsService.creatorEarnings({ period: selectedPeriod }),
        analyticsService.creatorCollaborations({ period: selectedPeriod }),
        analyticsService.creatorReviews({ period: selectedPeriod }),
      ])
      setOverview(overviewData)
      setEarnings(earningsData)
      setCollaborations(collaborationData)
      setReviews(reviewData)
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Analytics could not be loaded.'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    Promise.all([
      analyticsService.creatorOverview({ period: '30d' }),
      analyticsService.creatorEarnings({ period: '30d' }),
      analyticsService.creatorCollaborations({ period: '30d' }),
      analyticsService.creatorReviews({ period: '30d' }),
    ])
      .then(([overviewData, earningsData, collaborationData, reviewData]) => {
        if (!active) return
        setOverview(overviewData)
        setEarnings(earningsData)
        setCollaborations(collaborationData)
        setReviews(reviewData)
      })
      .catch((requestError) => {
        if (active) setError(getApiErrorMessage(requestError, 'Analytics could not be loaded.'))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const currencyTotals = (values = {}) => Object.entries(values).map(([currency, value]) => (
    <span key={currency} className="block">{currency} {value}</span>
  ))

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-[var(--color-accent)]">Performance</p>
          <h2 className="mt-2 text-3xl font-bold text-[var(--color-ink)]">Creator analytics</h2>
        </div>
        <label className="text-sm">
          <span className="mb-2 block font-semibold">Date range</span>
          <select
            value={period}
            onChange={(event) => {
              setPeriod(event.target.value)
              load(event.target.value)
            }}
            className="h-11 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-white px-3"
          >
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
            <option value="90d">Last 90 days</option>
            <option value="12m">Last 12 months</option>
          </select>
        </label>
      </div>
      {error && <p role="alert" className="mt-5 text-sm text-[var(--color-danger)]">{error}</p>}
      {loading ? (
        <Card className="mt-7 p-6 text-sm text-[var(--color-muted)]">Loading analytics…</Card>
      ) : overview ? (
        <>
          <div className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              ['Total collaborations', overview.total_collaborations, BriefcaseBusiness],
              ['Active collaborations', overview.active_collaborations, BarChart3],
              ['Completed collaborations', overview.completed_collaborations, BriefcaseBusiness],
              ['Confirmed earnings', Object.values(overview.earnings.confirmed_by_currency)[0] || '0.00', CircleDollarSign],
            ].map(([label, value, Icon]) => (
              <Card key={label} className="p-5">
                <Icon size={18} className="text-[var(--color-accent)]" />
                <p className="mt-4 text-2xl font-bold text-[var(--color-ink)]">{value}</p>
                <p className="mt-1 text-sm text-[var(--color-muted)]">{label}</p>
              </Card>
            ))}
          </div>
          <div className="mt-6 grid gap-5 lg:grid-cols-2">
            <Card className="p-5">
              <h3 className="font-bold text-[var(--color-ink)]">Applications</h3>
              <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <div><dt className="text-[var(--color-muted)]">Pending</dt><dd className="mt-1 text-lg font-bold">{overview.pending_applications}</dd></div>
                <div><dt className="text-[var(--color-muted)]">Accepted</dt><dd className="mt-1 text-lg font-bold">{overview.accepted_applications}</dd></div>
                <div><dt className="text-[var(--color-muted)]">Rejected</dt><dd className="mt-1 text-lg font-bold">{overview.rejected_applications}</dd></div>
                <div><dt className="text-[var(--color-muted)]">Withdrawn</dt><dd className="mt-1 text-lg font-bold">{overview.withdrawn_applications}</dd></div>
              </dl>
            </Card>
            <Card className="p-5">
              <h3 className="font-bold text-[var(--color-ink)]">Earnings and payouts</h3>
              <div className="mt-4 grid gap-3 text-sm">
                <div><span className="text-[var(--color-muted)]">Available: </span>{currencyTotals(earnings?.available_by_currency)}</div>
                <div><span className="text-[var(--color-muted)]">Pending: </span>{currencyTotals(earnings?.pending_by_currency)}</div>
                <div><span className="text-[var(--color-muted)]">Completed payouts: </span>{currencyTotals(earnings ? overview.completed_payouts : {})}</div>
              </div>
            </Card>
            <Card className="p-5">
              <div className="flex items-center gap-2">
                <Star size={18} className="text-[var(--color-action)]" />
                <h3 className="font-bold text-[var(--color-ink)]">Reviews</h3>
              </div>
              <p className="mt-4 text-3xl font-bold">{reviews?.average_rating ? Number(reviews.average_rating).toFixed(2) : 'No rating'}</p>
              <p className="mt-1 text-sm text-[var(--color-muted)]">{reviews?.total_reviews || 0} published reviews</p>
              <p className="mt-4 text-xs font-semibold text-[var(--color-muted)]">Rating distribution</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {[5, 4, 3, 2, 1].map((stars) => (
                  <span key={stars} className="rounded-full bg-[var(--color-surface-subtle)] px-2.5 py-1 text-xs">
                    {stars}★ {reviews?.rating_distribution?.[String(stars)] || 0}
                  </span>
                ))}
              </div>
              <div className="mt-4 border-t border-[var(--color-border)] pt-4">
                <h4 className="text-sm font-semibold">Recent feedback</h4>
                {reviews?.recent_feedback?.length ? (
                  <ul className="mt-2 space-y-2">
                    {reviews.recent_feedback.map((item) => (
                      <li key={item.id} className="text-sm text-[var(--color-muted)]">
                        <span className="font-semibold text-[var(--color-ink)]">{item.rating}/5</span>
                        {item.feedback && <span> · {item.feedback}</span>}
                      </li>
                    ))}
                  </ul>
                ) : <p className="mt-2 text-sm text-[var(--color-muted)]">No written feedback in this period.</p>}
              </div>
            </Card>
            <Card className="p-5">
              <h3 className="font-bold text-[var(--color-ink)]">Portfolio engagement</h3>
              <p className="mt-3 text-sm text-[var(--color-muted)]">
                Portfolio view and engagement tracking is not yet available. No impression or reach metrics are fabricated.
              </p>
            </Card>
          </div>
          {collaborations?.status_distribution && (
            <Card className="mt-6 p-5">
              <h3 className="font-bold text-[var(--color-ink)]">Collaboration status</h3>
              <div className="mt-4 flex flex-wrap gap-3">
                {Object.entries(collaborations.status_distribution).map(([status, count]) => (
                  <span key={status} className="rounded-full bg-[var(--color-surface-subtle)] px-3 py-1.5 text-sm">{status}: <strong>{count}</strong></span>
                ))}
                {!Object.keys(collaborations.status_distribution).length && <p className="text-sm text-[var(--color-muted)]">No collaboration activity.</p>}
              </div>
            </Card>
          )}
        </>
      ) : null}
    </div>
  )
}
