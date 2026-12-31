import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'

import { Card } from '../../components/ui/Card'
import { analyticsService } from '../../services/analyticsService'
import { getApiErrorMessage } from '../../utils/authHelpers'

export function CampaignAnalyticsPage() {
  const { campaignId } = useParams()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    analyticsService.campaign(campaignId)
      .then((result) => {
        if (active) setData(result)
      })
      .catch((requestError) => {
        if (active) setError(getApiErrorMessage(requestError, 'Campaign analytics could not be loaded.'))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [campaignId])

  return (
    <div className="mx-auto max-w-6xl">
      <p className="text-sm font-semibold text-[var(--color-action)]">Campaign performance</p>
      <h2 className="mt-2 text-3xl font-bold text-[var(--color-ink)]">
        {data?.campaign?.title || 'Campaign analytics'}
      </h2>
      {error && <p role="alert" className="mt-5 text-sm text-[var(--color-danger)]">{error}</p>}
      {loading ? (
        <Card className="mt-7 p-6 text-sm text-[var(--color-muted)]">Loading campaign analytics…</Card>
      ) : data ? (
        <div className="mt-7 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ['Applications', data.applications.total],
            ['Conversion', `${data.applications.conversion_rate}%`],
            ['Active collaborations', data.collaborations.active],
            ['Completed collaborations', data.collaborations.completed],
          ].map(([label, value]) => (
            <Card key={label} className="p-5">
              <p className="text-2xl font-bold text-[var(--color-ink)]">{value}</p>
              <p className="mt-1 text-sm text-[var(--color-muted)]">{label}</p>
            </Card>
          ))}
          <Card className="p-5 sm:col-span-2 lg:col-span-4">
            <h3 className="font-bold text-[var(--color-ink)]">Successful payments and refunds</h3>
            <p className="mt-3 text-sm text-[var(--color-muted)]">
              {Object.entries(data.payments.successful_by_currency).map(([currency, value]) => `${currency}: ${value}`).join(', ') || 'No successful payments'}
            </p>
            <p className="mt-2 text-sm text-[var(--color-muted)]">
              Refunds: {Object.entries(data.payments.refunds_by_currency).map(([currency, value]) => `${currency}: ${value}`).join(', ') || 'None'}
            </p>
          </Card>
        </div>
      ) : null}
    </div>
  )
}
