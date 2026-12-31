import { useEffect, useState } from 'react'

import { Card } from '../../components/ui/Card'
import { analyticsService } from '../../services/analyticsService'
import { getApiErrorMessage } from '../../utils/authHelpers'

export function AdminAnalyticsPage() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    analyticsService.adminOverview({ period: '30d' })
      .then((result) => {
        if (active) setData(result)
      })
      .catch((requestError) => {
        if (active) setError(getApiErrorMessage(requestError, 'Administrative analytics could not be loaded.'))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  return (
    <div className="mx-auto max-w-6xl">
      <p className="text-sm font-semibold text-[var(--color-accent)]">Administration</p>
      <h2 className="mt-2 text-3xl font-bold text-[var(--color-ink)]">Platform analytics</h2>
      {error && <p role="alert" className="mt-5 text-sm text-[var(--color-danger)]">{error}</p>}
      {loading ? (
        <Card className="mt-7 p-6 text-sm text-[var(--color-muted)]">Loading platform analytics…</Card>
      ) : data ? (
        <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ['Creators', data.registered_creators],
            ['Organizations', data.registered_organizations],
            ['Campaigns', data.campaign_totals.total],
            ['Collaborations', data.collaboration_totals.total],
            ['Applications', data.application_totals.total],
            ['Published reviews', data.reviews.published],
            ['Hidden reviews', data.reviews.hidden],
            ['Pending reviews', data.reviews.pending],
          ].map(([label, value]) => (
            <Card key={label} className="p-5">
              <p className="text-2xl font-bold text-[var(--color-ink)]">{value}</p>
              <p className="mt-1 text-sm text-[var(--color-muted)]">{label}</p>
            </Card>
          ))}
        </div>
      ) : null}
    </div>
  )
}
