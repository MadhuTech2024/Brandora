import { ArrowLeft, MapPin, Users } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'

import { ErrorPanel } from '../../components/advertiser/ErrorPanel'
import { LoadingPanel } from '../../components/advertiser/LoadingPanel'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { useAdvertiserResource } from '../../hooks/useAdvertiserResource'
import { advertiserService } from '../../services/advertiserService'
import { messagingService } from '../../services/messagingService'
import { getApiErrorMessage } from '../../utils/authHelpers'

function formatAudience(value) {
  if (value >= 1000000) return `${(value / 1000000).toFixed(1)}M`
  if (value >= 1000) return `${Math.round(value / 1000)}K`
  return value
}

export function AdvertiserCreatorProfilePage() {
  const { creatorId } = useParams()
  const navigate = useNavigate()
  const [messageError, setMessageError] = useState('')
  const [startingConversation, setStartingConversation] = useState(false)
  const resource = useAdvertiserResource(
    (signal) => advertiserService.getCreator(creatorId, { signal }),
    [creatorId],
  )

  if (resource.error) return <ErrorPanel message={resource.error} onRetry={resource.reload} />
  if (resource.isLoading) return <LoadingPanel rows={5} />

  const creator = resource.data

  const openConversation = async () => {
    if (startingConversation) return
    setStartingConversation(true)
    setMessageError('')
    try {
      const conversation = await messagingService.createConversation({
        recipient_id: Number(creatorId),
      })
      navigate(`/advertiser/messages/${conversation.id}`)
    } catch (error) {
      setMessageError(getApiErrorMessage(error, 'A conversation could not be opened.'))
    } finally {
      setStartingConversation(false)
    }
  }

  return (
    <div className="mx-auto max-w-5xl">
      <Link
        to="/advertiser/discover"
        className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--color-muted)]"
      >
        <ArrowLeft size={16} /> Back to discovery
      </Link>
      <Card className="mt-5 overflow-hidden">
        <div className="grid gap-6 p-5 sm:p-7 md:grid-cols-[220px_minmax(0,1fr)]">
          {creator.image_url ? (
            <img
              src={creator.image_url}
              alt={creator.display_name}
              className="aspect-square w-full rounded-[var(--radius-lg)] object-cover"
            />
          ) : (
            <div className="aspect-square w-full rounded-[var(--radius-lg)] bg-[var(--color-brand-soft)]" />
          )}
          <div>
            <div className="flex flex-wrap gap-2">
              {creator.category && <Badge variant="action">{creator.category}</Badge>}
              {creator.platforms.map((platform) => (
                <Badge key={platform} variant="neutral">{platform}</Badge>
              ))}
            </div>
            <h2 className="mt-4 text-3xl font-bold text-[var(--color-ink)]">
              {creator.display_name}
            </h2>
            <p className="mt-2 flex items-center gap-1 text-sm text-[var(--color-muted)]">
              <MapPin size={15} /> {creator.location || 'Location not provided'}
            </p>
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] p-4">
                <Users size={18} className="text-[var(--color-action)]" />
                <p className="mt-3 text-xl font-bold text-[var(--color-ink)]">
                  {formatAudience(creator.audience_size)}
                </p>
                <p className="text-xs text-[var(--color-muted)]">Audience size</p>
              </div>
              <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] p-4">
                <p className="text-xl font-bold text-[var(--color-ink)]">
                  ${Number(creator.starting_price).toLocaleString()}
                </p>
                <p className="text-xs text-[var(--color-muted)]">Starting price</p>
              </div>
            </div>
            <Button as={Link} to="/advertiser/requests" className="mt-6">
              Create collaboration request
            </Button>
            <Button
              type="button"
              variant="secondary"
              className="mt-6 md:ml-3"
              onClick={openConversation}
              disabled={startingConversation}
            >
              {startingConversation ? 'Opening…' : 'Message'}
            </Button>
            {messageError && (
              <p role="alert" className="mt-3 text-sm text-[var(--color-danger)]">
                {messageError}
              </p>
            )}
          </div>
        </div>
      </Card>
    </div>
  )
}
