import { useState } from 'react'
import { Image } from 'lucide-react'

import { ErrorPanel } from '../../components/advertiser/ErrorPanel'
import { LoadingPanel } from '../../components/advertiser/LoadingPanel'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { useAdvertiserResource } from '../../hooks/useAdvertiserResource'
import { advertiserService } from '../../services/advertiserService'
import { getApiErrorMessage } from '../../utils/authHelpers'

export function AdvertiserPortfolioPage() {
  const [actionId, setActionId] = useState(null)
  const [error, setError] = useState('')
  const resource = useAdvertiserResource(
    (signal) => advertiserService.getCampaigns({ status: 'COMPLETED', page: 1 }, { signal }),
    [],
  )
  const campaigns = advertiserService.listData({ data: resource.data })

  const togglePublished = async (campaign) => {
    setActionId(campaign.id)
    setError('')
    try {
      if (campaign.is_published) {
        await advertiserService.unpublishCampaignPortfolio(campaign.id)
      } else {
        await advertiserService.publishCampaignPortfolio(campaign.id)
      }
      await resource.reload()
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'The campaign showcase could not be updated.'))
    } finally {
      setActionId(null)
    }
  }

  if (resource.error) return <ErrorPanel message={resource.error} onRetry={resource.reload} />
  if (resource.isLoading) return <LoadingPanel rows={4} />

  return (
    <div className="mx-auto max-w-6xl">
      <div>
        <p className="text-sm font-semibold text-[var(--color-action)]">Organization work</p>
        <h2 className="mt-2 text-3xl font-bold text-[var(--color-ink)]">Portfolio</h2>
        <p className="mt-2 text-sm text-[var(--color-muted)">
          Publish only completed campaigns with approved deliverables.
        </p>
      </div>
      {error && <p role="alert" className="mt-5 text-sm text-[var(--color-danger)]">{error}</p>}
      {campaigns.length ? (
        <div className="mt-7 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {campaigns.map((campaign) => (
            <Card key={campaign.id} className="p-5">
              <span className="grid h-11 w-11 place-items-center rounded-[var(--radius-md)] bg-[var(--color-action-soft)] text-[var(--color-action)]">
                <Image size={20} />
              </span>
              <h3 className="mt-4 font-bold text-[var(--color-ink)]">{campaign.title}</h3>
              <p className="mt-2 line-clamp-3 text-sm leading-6 text-[var(--color-muted)]">{campaign.description}</p>
              <p className="mt-3 text-xs font-semibold text-[var(--color-muted)]">
                {campaign.is_published ? 'Published showcase' : 'Unpublished'}
              </p>
              <Button
                variant="secondary"
                className="mt-5 w-full"
                disabled={actionId === campaign.id}
                onClick={() => togglePublished(campaign)}
              >
                {campaign.is_published ? 'Unpublish' : 'Publish showcase'}
              </Button>
            </Card>
          ))}
        </div>
      ) : (
        <Card className="mt-7 p-10 text-center">
          <h3 className="font-bold text-[var(--color-ink)]">No completed campaigns yet</h3>
          <p className="mt-2 text-sm text-[var(--color-muted)]">Completed campaigns can be published here after approved work is recorded.</p>
        </Card>
      )}
    </div>
  )
}
