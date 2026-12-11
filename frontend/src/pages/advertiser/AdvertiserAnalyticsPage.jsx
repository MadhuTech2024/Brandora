import { BarChart3, BriefcaseBusiness, CheckCircle2, CircleDollarSign, Clock3 } from 'lucide-react'

import { ErrorPanel } from '../../components/advertiser/ErrorPanel'
import { LoadingPanel } from '../../components/advertiser/LoadingPanel'
import { Card } from '../../components/ui/Card'
import { useAdvertiserResource } from '../../hooks/useAdvertiserResource'
import { advertiserService } from '../../services/advertiserService'

function money(value) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(value || 0)
}

export function AdvertiserAnalyticsPage() {
  const resource = useAdvertiserResource(() => advertiserService.getDashboard(), [])

  if (resource.error) return <ErrorPanel message={resource.error} onRetry={resource.reload} />
  if (resource.isLoading) return <LoadingPanel rows={4} />

  const data = resource.data
  const metrics = [
    ['Total campaigns', data.total_campaigns, BriefcaseBusiness],
    ['Active campaigns', data.active_campaigns, Clock3],
    ['Completed campaigns', data.completed_campaigns, CheckCircle2],
    ['Total budget', money(data.total_budget), CircleDollarSign],
  ]

  return (
    <div className="mx-auto max-w-6xl">
      <div>
        <p className="text-sm font-semibold text-[var(--color-action)]">Campaign analytics</p>
        <h2 className="mt-2 text-3xl font-bold text-[var(--color-ink)]">Performance overview</h2>
        <p className="mt-2 text-sm text-[var(--color-muted)]">Metrics are calculated only from your persisted campaign and request data.</p>
      </div>
      <div className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map(([label, value, Icon]) => (
          <Card key={label} className="p-5">
            <Icon size={19} className="text-[var(--color-action)]" />
            <p className="mt-5 text-2xl font-bold text-[var(--color-ink)]">{value}</p>
            <p className="mt-1 text-sm text-[var(--color-muted)]">{label}</p>
          </Card>
        ))}
      </div>
      <Card className="mt-6 p-6">
        <div className="flex items-start gap-3">
          <BarChart3 size={20} className="mt-0.5 text-[var(--color-action)]" />
          <div>
            <h3 className="font-bold text-[var(--color-ink)]">Performance tracking is not connected</h3>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--color-muted)]">Impressions, engagement, reach, conversions, ROI, and revenue are not displayed because AdConnect does not currently store those performance signals.</p>
          </div>
        </div>
      </Card>
    </div>
  )
}
