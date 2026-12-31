import { BarChart3, BriefcaseBusiness, CheckCircle2, CircleDollarSign, Clock3, Star } from 'lucide-react'
import { useEffect, useState } from 'react'

import { Card } from '../../components/ui/Card'
import { analyticsService } from '../../services/analyticsService'
import { getApiErrorMessage } from '../../utils/authHelpers'

export function AdvertiserAnalyticsPage() {
  const [period, setPeriod] = useState('30d')
  const [overview, setOverview] = useState(null)
  const [applications, setApplications] = useState(null)
  const [spending, setSpending] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = async (selectedPeriod = period) => {
    setLoading(true)
    setError('')
    try {
      const [overviewData, applicationData, spendingData] = await Promise.all([
        analyticsService.organizationOverview({ period: selectedPeriod }),
        analyticsService.organizationApplications({ period: selectedPeriod }),
        analyticsService.organizationSpending({ period: selectedPeriod }),
      ])
      setOverview(overviewData)
      setApplications(applicationData)
      setSpending(spendingData)
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Analytics could not be loaded.'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    Promise.all([
      analyticsService.organizationOverview({ period: '30d' }),
      analyticsService.organizationApplications({ period: '30d' }),
      analyticsService.organizationSpending({ period: '30d' }),
    ])
      .then(([overviewData, applicationData, spendingData]) => {
        if (!active) return
        setOverview(overviewData)
        setApplications(applicationData)
        setSpending(spendingData)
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

  const moneyEntries = (value = {}) => Object.entries(value)

  return (
    <div className="mx-auto max-w-6xl">
      <div>
        <p className="text-sm font-semibold text-[var(--color-action)]">Campaign analytics</p>
        <h2 className="mt-2 text-3xl font-bold text-[var(--color-ink)]">Performance overview</h2>
        <p className="mt-2 text-sm text-[var(--color-muted)]">Metrics are calculated only from your persisted campaign and request data.</p>
        <label className="mt-4 text-sm sm:mt-0">
          <span className="mb-2 block font-semibold">Date range</span>
          <select value={period} onChange={(event) => { setPeriod(event.target.value); load(event.target.value) }} className="h-11 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-white px-3">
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
          ['Total campaigns', overview.campaigns.total, BriefcaseBusiness],
          ['Active campaigns', overview.campaigns.active, Clock3],
          ['Completed campaigns', overview.campaigns.completed, CheckCircle2],
          ['Successful spend', moneyEntries(spending?.successful_spending_by_currency).map(([currency, value]) => `${currency} ${value}`).join(', ') || 'No payments', CircleDollarSign],
        ].map(([label, value, Icon]) => (
          <Card key={label} className="p-5">
            <Icon size={19} className="text-[var(--color-action)]" />
            <p className="mt-5 text-2xl font-bold text-[var(--color-ink)]">{value}</p>
            <p className="mt-1 text-sm text-[var(--color-muted)]">{label}</p>
          </Card>
        ))}
      </div>
      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <h3 className="font-bold text-[var(--color-ink)]">Applications</h3>
          <p className="mt-4 text-3xl font-bold text-[var(--color-ink)]">{applications?.conversion_rate || 0}%</p>
          <p className="mt-1 text-sm text-[var(--color-muted)]">Accepted applications / total applications</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {Object.entries(applications?.status_distribution || {}).map(([status, count]) => (
              <span key={status} className="rounded-full bg-[var(--color-surface-subtle)] px-3 py-1.5 text-sm">{status}: <strong>{count}</strong></span>
            ))}
            {!Object.keys(applications?.status_distribution || {}).length && <p className="text-sm text-[var(--color-muted)]">No applications.</p>}
          </div>
        </Card>
        <Card className="p-5">
          <h3 className="font-bold text-[var(--color-ink)]">Spending and refunds</h3>
          <div className="mt-4 space-y-3 text-sm">
            <p><span className="text-[var(--color-muted)]">Pending:</span> {moneyEntries(spending?.pending_payments_by_currency).map(([c,v]) => `${c} ${v}`).join(', ') || 'None'}</p>
            <p><span className="text-[var(--color-muted)]">Failed:</span> {moneyEntries(spending?.failed_payments_by_currency).map(([c,v]) => `${c} ${v}`).join(', ') || 'None'}</p>
            <p><span className="text-[var(--color-muted)]">Refunds:</span> {moneyEntries(spending?.refunds_by_currency).map(([c,v]) => `${c} ${v}`).join(', ') || 'None'}</p>
          </div>
        </Card>
        <Card className="p-5">
          <div className="flex items-center gap-2">
            <Star size={18} className="text-[var(--color-action)]" />
            <h3 className="font-bold text-[var(--color-ink)]">Creator reputation</h3>
          </div>
          <p className="mt-4 text-3xl font-bold text-[var(--color-ink)]">
            {overview.reviews?.average_rating
              ? Number(overview.reviews.average_rating).toFixed(2)
              : 'No rating'}
          </p>
          <p className="mt-1 text-sm text-[var(--color-muted)]">
            {overview.reviews?.total_reviews || 0} published reviews
          </p>
          <p className="mt-4 text-xs font-semibold text-[var(--color-muted)]">Rating distribution</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {[5, 4, 3, 2, 1].map((stars) => (
              <span key={stars} className="rounded-full bg-[var(--color-surface-subtle)] px-2.5 py-1 text-xs">
                {stars}★ {overview.reviews?.rating_distribution?.[String(stars)] || 0}
              </span>
            ))}
          </div>
          <div className="mt-4 border-t border-[var(--color-border)] pt-4">
            <h4 className="text-sm font-semibold">Recent feedback</h4>
            {overview.reviews?.recent_feedback?.length ? (
              <ul className="mt-2 space-y-2">
                {overview.reviews.recent_feedback.map((item) => (
                  <li key={item.id} className="text-sm text-[var(--color-muted)]">
                    <span className="font-semibold text-[var(--color-ink)]">{item.rating}/5</span>
                    {item.feedback && <span> · {item.feedback}</span>}
                  </li>
                ))}
              </ul>
            ) : <p className="mt-2 text-sm text-[var(--color-muted)]">No written feedback in this period.</p>}
          </div>
        </Card>
      </div>
      <Card className="mt-6 p-6">
        <div className="flex items-start gap-3">
          <BarChart3 size={20} className="mt-0.5 text-[var(--color-action)]" />
          <div>
            <h3 className="font-bold text-[var(--color-ink)]">Unavailable marketing metrics</h3>
            <p className="mt-2 text-sm leading-6 text-[var(--color-muted)]">Impressions, engagement, reach, conversions, ROI, and revenue are not displayed because Brandora does not persist those signals.</p>
          </div>
        </div>
      </Card>
      </>
      ) : null}
    </div>
  )
}
