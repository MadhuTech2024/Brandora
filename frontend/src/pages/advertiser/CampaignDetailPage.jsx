import { ArrowLeft, CalendarDays, CircleDollarSign, Layers3, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'

import { ErrorPanel } from '../../components/advertiser/ErrorPanel'
import { LoadingPanel } from '../../components/advertiser/LoadingPanel'
import { StatusBadge } from '../../components/advertiser/StatusBadge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { useAdvertiserResource } from '../../hooks/useAdvertiserResource'
import { advertiserService } from '../../services/advertiserService'

function formatMoney(value) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(value || 0)
}

export function CampaignDetailPage() {
  const { campaignId } = useParams()
  const navigate = useNavigate()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const resource = useAdvertiserResource(
    () => advertiserService.getCampaign(campaignId),
    [campaignId],
  )

  const handleDelete = async () => {
    setIsDeleting(true)
    try {
      await advertiserService.deleteCampaign(campaignId)
      navigate('/advertiser/campaigns', { replace: true })
    } finally {
      setIsDeleting(false)
    }
  }

  if (resource.error) {
    return <ErrorPanel message={resource.error} onRetry={resource.reload} />
  }
  if (resource.isLoading) return <LoadingPanel rows={5} />

  const campaign = resource.data
  return (
    <div className="mx-auto max-w-6xl">
      <Link
        to="/advertiser/campaigns"
        className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--color-muted)]"
      >
        <ArrowLeft size={16} /> Back to campaigns
      </Link>
      <div className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <h2 className="text-3xl font-bold text-[var(--color-ink)]">{campaign.title}</h2>
            <StatusBadge status={campaign.status} />
          </div>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--color-muted)]">
            {campaign.description}
          </p>
        </div>
        <Button variant="secondary" onClick={() => setConfirmDelete(true)}>
          <Trash2 size={16} /> Cancel campaign
        </Button>
      </div>

      <div className="mt-7 grid gap-5 md:grid-cols-3">
        {[
          [CircleDollarSign, 'Budget', formatMoney(campaign.budget)],
          [CalendarDays, 'Timeline', `${campaign.start_date} – ${campaign.end_date}`],
          [Layers3, 'Collaborations', campaign.collaboration_count],
        ].map(([Icon, label, value]) => (
          <Card key={label} className="p-5">
            <Icon size={19} className="text-[var(--color-action)]" />
            <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-[var(--color-muted)]">
              {label}
            </p>
            <p className="mt-1 font-bold text-[var(--color-ink)]">{value}</p>
          </Card>
        ))}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card className="p-5 sm:p-6">
          <h3 className="font-bold text-[var(--color-ink)]">Campaign brief</h3>
          <dl className="mt-5 grid gap-5 sm:grid-cols-2">
            {[
              ['Objective', campaign.objective],
              ['Category', campaign.category],
              ['Target audience', campaign.target_audience],
              ['Platforms', campaign.platforms.join(', ')],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs font-semibold uppercase tracking-wide text-[var(--color-muted)]">
                  {label}
                </dt>
                <dd className="mt-1 text-sm text-[var(--color-ink)]">{value}</dd>
              </div>
            ))}
          </dl>
          {campaign.deliverable_requirements && (
            <div className="mt-6 border-t border-[var(--color-border)] pt-5">
              <h4 className="text-sm font-bold text-[var(--color-ink)]">
                Deliverable requirements
              </h4>
              <p className="mt-2 text-sm leading-6 text-[var(--color-muted)]">
                {campaign.deliverable_requirements}
              </p>
            </div>
          )}
        </Card>
        <Card className="p-5 sm:p-6">
          <h3 className="font-bold text-[var(--color-ink)]">Next actions</h3>
          <div className="mt-5 space-y-3">
            <Button as={Link} to="/advertiser/discover" className="w-full">
              Discover creators
            </Button>
            <Button as={Link} to="/advertiser/requests" variant="secondary" className="w-full">
              View collaborations
            </Button>
          </div>
        </Card>
      </div>

      {confirmDelete && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-[rgba(15,27,45,0.55)] p-4">
          <div role="dialog" aria-modal="true" className="w-full max-w-md rounded-[var(--radius-lg)] bg-white p-6 shadow-[var(--shadow-modal)]">
            <h3 className="text-xl font-bold text-[var(--color-ink)]">Delete this campaign?</h3>
            <p className="mt-3 text-sm leading-6 text-[var(--color-muted)]">
              This removes the campaign and its associated collaboration records. This action cannot be undone.
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <Button variant="secondary" onClick={() => setConfirmDelete(false)}>
                Keep campaign
              </Button>
              <Button
                className="bg-[var(--color-danger)] hover:bg-[#912018]"
                disabled={isDeleting}
                onClick={handleDelete}
              >
                Delete campaign
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
