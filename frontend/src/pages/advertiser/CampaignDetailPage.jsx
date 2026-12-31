import {
  ArrowLeft,
  Ban,
  CalendarDays,
  CircleDollarSign,
  Edit3,
  Layers3,
  Send,
} from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'

import { ErrorPanel } from '../../components/advertiser/ErrorPanel'
import { LoadingPanel } from '../../components/advertiser/LoadingPanel'
import { StatusBadge } from '../../components/advertiser/StatusBadge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import { Modal } from '../../components/ui/Modal'
import { useAdvertiserResource } from '../../hooks/useAdvertiserResource'
import { advertiserService } from '../../services/advertiserService'
import { getApiErrorMessage, normalizeApiErrors } from '../../utils/authHelpers'

const platformOptions = ['Instagram', 'TikTok', 'YouTube', 'Facebook', 'LinkedIn']

function formatMoney(value) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(value || 0)
}

export function CampaignDetailPage() {
  const { campaignId } = useParams()
  const [cancelError, setCancelError] = useState('')
  const [cancelMessage, setCancelMessage] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [isCancelling, setIsCancelling] = useState(false)
  const [isPublishing, setIsPublishing] = useState(false)
  const [actionError, setActionError] = useState('')
  const [editOpen, setEditOpen] = useState(false)
  const [editValues, setEditValues] = useState(null)
  const [editErrors, setEditErrors] = useState({})
  const [editFormError, setEditFormError] = useState('')
  const [isSavingEdit, setIsSavingEdit] = useState(false)

  const resource = useAdvertiserResource(
    (signal) => advertiserService.getCampaign(campaignId, { signal }),
    [campaignId],
  )

  const handlePublish = async () => {
    setIsPublishing(true)
    setActionError('')
    setCancelMessage('')
    try {
      const updated = await advertiserService.updateCampaign(campaignId, {
        status: 'PUBLISHED',
      })
      resource.setData(updated)
      setCancelMessage('Campaign published and now visible in creator discovery.')
      await resource.reload()
    } catch (requestError) {
      setActionError(
        getApiErrorMessage(requestError, 'The campaign could not be published.'),
      )
    } finally {
      setIsPublishing(false)
    }
  }

  const openEditModal = () => {
    if (!resource.data) return
    setEditValues({
      title: resource.data.title || '',
      description: resource.data.description || '',
      objective: resource.data.objective || '',
      category: resource.data.category || '',
      target_audience: resource.data.target_audience || '',
      platforms: resource.data.platforms || [],
      budget: resource.data.budget || '',
      start_date: resource.data.start_date || '',
      end_date: resource.data.end_date || '',
      max_creators:
        resource.data.max_creators != null ? String(resource.data.max_creators) : '',
      deliverable_requirements: resource.data.deliverable_requirements || '',
      guidelines: resource.data.guidelines || '',
    })
    setEditErrors({})
    setEditFormError('')
    setEditOpen(true)
  }

  const handleEditSubmit = async (event) => {
    event.preventDefault()
    if (!editValues) return
    setIsSavingEdit(true)
    setEditErrors({})
    setEditFormError('')
    try {
      const updated = await advertiserService.updateCampaign(campaignId, {
        ...editValues,
        budget: Number(editValues.budget),
        max_creators: editValues.max_creators ? Number(editValues.max_creators) : null,
      })
      resource.setData(updated)
      setEditOpen(false)
      setCancelMessage('Campaign details updated.')
      await resource.reload()
    } catch (requestError) {
      const normalized = normalizeApiErrors(requestError)
      setEditErrors(normalized.fields)
      setEditFormError(
        normalized.form ||
          Object.values(normalized.fields).flat().join(' ') ||
          getApiErrorMessage(requestError, 'The campaign could not be updated.'),
      )
    } finally {
      setIsSavingEdit(false)
    }
  }

  const handleCancel = async () => {
    setIsCancelling(true)
    setCancelError('')
    setCancelMessage('')
    try {
      const campaign = await advertiserService.cancelCampaign(campaignId)
      resource.setData(campaign)
      setConfirmDelete(false)
      setCancelMessage(
        'Campaign cancelled. Existing collaborations and deliverables are preserved.',
      )
      await resource.reload()
    } catch (requestError) {
      setCancelError(getApiErrorMessage(requestError, 'The campaign could not be cancelled.'))
    } finally {
      setIsCancelling(false)
    }
  }

  if (resource.error && !resource.data) {
    return <ErrorPanel message={resource.error} onRetry={resource.reload} />
  }
  if (resource.isLoading && !resource.data) return <LoadingPanel rows={5} />

  const campaign = resource.data
  const canEdit = ['DRAFT', 'PUBLISHED', 'IN_PROGRESS'].includes(campaign.status)
  const canCancel = ['DRAFT', 'PUBLISHED', 'IN_PROGRESS'].includes(campaign.status)

  return (
    <div className="mx-auto max-w-6xl">
      <Link
        to="/advertiser/campaigns"
        className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--color-muted)] hover:text-[var(--color-ink)]"
      >
        <ArrowLeft size={16} /> Back to campaigns
      </Link>
      <div className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-3xl font-bold text-[var(--color-ink)]">{campaign.title}</h2>
            <StatusBadge
              status={campaign.is_moderation_restricted ? 'RESTRICTED' : campaign.status}
            />
          </div>
          {campaign.max_creators != null && (
            <p className="mt-3 text-sm text-[var(--color-muted)]">
              Capacity: {campaign.active_creator_count} of {campaign.max_creators} commitments
              {' · '}
              {Math.max(0, campaign.max_creators - campaign.active_creator_count)} slots remaining
            </p>
          )}
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--color-muted)]">
            {campaign.description}
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          {campaign.status === 'DRAFT' && (
            <Button onClick={handlePublish} loading={isPublishing}>
              <Send size={15} /> Publish campaign
            </Button>
          )}
          {canEdit && (
            <Button variant="secondary" onClick={openEditModal}>
              <Edit3 size={15} /> Edit campaign
            </Button>
          )}
          {canCancel && (
            <Button
              variant="secondary"
              onClick={() => {
                setCancelError('')
                setConfirmDelete(true)
              }}
            >
              <Ban size={16} /> Cancel campaign
            </Button>
          )}
        </div>
      </div>

      {cancelMessage && (
        <p
          role="status"
          className="mt-5 rounded-[var(--radius-md)] bg-[var(--color-success-soft)] p-3 text-sm font-semibold text-[var(--color-success)]"
        >
          {cancelMessage}
        </p>
      )}
      {actionError && (
        <p
          role="alert"
          className="mt-5 rounded-[var(--radius-md)] bg-[var(--color-danger-soft)] p-3 text-sm text-[var(--color-danger)]"
        >
          {actionError}
        </p>
      )}
      {resource.error && (
        <div className="mt-5">
          <ErrorPanel message={resource.error} onRetry={resource.reload} />
        </div>
      )}

      <div className="mt-7 grid gap-5 md:grid-cols-3">
        {[
          [CircleDollarSign, 'Budget', formatMoney(campaign.budget)],
          [CalendarDays, 'Timeline', `${campaign.start_date} – ${campaign.end_date}`],
          [Layers3, 'Active commitments', campaign.active_creator_count],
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
        <div className="space-y-6">
          {campaign.product_images?.length > 0 && (
            <Card className="p-5 sm:p-6">
              <h3 className="font-bold text-[var(--color-ink)]">Product images</h3>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {campaign.product_images.map((item) => {
                  const url = typeof item === 'string' ? item : item?.url
                  return (
                    <img
                      key={item?.id || url}
                      src={url}
                      alt=""
                      className="aspect-[16/10] w-full rounded-[var(--radius-md)] border border-[var(--color-border)] object-cover"
                    />
                  )
                })}
              </div>
            </Card>
          )}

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
                <p className="mt-2 whitespace-pre-line text-sm leading-6 text-[var(--color-muted)]">
                  {campaign.deliverable_requirements}
                </p>
              </div>
            )}
            {campaign.guidelines && (
              <div className="mt-5 border-t border-[var(--color-border)] pt-5">
                <h4 className="text-sm font-bold text-[var(--color-ink)]">Guidelines</h4>
                <p className="mt-2 whitespace-pre-line text-sm leading-6 text-[var(--color-muted)]">
                  {campaign.guidelines}
                </p>
              </div>
            )}
          </Card>
        </div>

        <Card className="h-fit p-5 sm:p-6">
          <h3 className="font-bold text-[var(--color-ink)]">Next actions</h3>
          <div className="mt-5 space-y-3">
            <Button as={Link} to="/advertiser/discover" className="w-full">
              Discover creators
            </Button>
            <Button as={Link} to="/advertiser/requests" variant="secondary" className="w-full">
              View collaborations
            </Button>
            <Button
              as={Link}
              to={`/advertiser/applications?campaign_id=${campaign.id}`}
              variant="secondary"
              className="w-full"
            >
              Review applications
            </Button>
          </div>
        </Card>
      </div>

      <Modal
        open={editOpen}
        onClose={() => {
          if (!isSavingEdit) setEditOpen(false)
        }}
        title="Edit campaign"
        description="Update campaign details, timeline, budget, and deliverables."
      >
        {editValues && (
          <form onSubmit={handleEditSubmit} className="space-y-4">
            {editFormError && (
              <p
                role="alert"
                className="rounded-[var(--radius-md)] bg-[var(--color-danger-soft)] px-4 py-3 text-sm text-[var(--color-danger)]"
              >
                {editFormError}
              </p>
            )}
            <Input
              id="edit-campaign-title"
              label="Campaign title"
              value={editValues.title}
              onChange={(event) =>
                setEditValues((current) => ({ ...current, title: event.target.value }))
              }
              error={editErrors.title}
            />
            <label className="block">
              <span className="mb-2 block text-sm font-semibold text-[var(--color-ink)]">
                Description
              </span>
              <textarea
                rows={3}
                value={editValues.description}
                onChange={(event) =>
                  setEditValues((current) => ({ ...current, description: event.target.value }))
                }
                className="w-full rounded-[var(--radius-md)] border border-[var(--color-border)] px-3.5 py-2.5 text-sm"
              />
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                id="edit-campaign-objective"
                label="Objective"
                value={editValues.objective}
                onChange={(event) =>
                  setEditValues((current) => ({ ...current, objective: event.target.value }))
                }
              />
              <Input
                id="edit-campaign-category"
                label="Category"
                value={editValues.category}
                onChange={(event) =>
                  setEditValues((current) => ({ ...current, category: event.target.value }))
                }
              />
              <Input
                id="edit-campaign-budget"
                label="Campaign budget (USD)"
                type="number"
                min="0"
                step="0.01"
                value={editValues.budget}
                onChange={(event) =>
                  setEditValues((current) => ({ ...current, budget: event.target.value }))
                }
              />
              <Input
                id="edit-campaign-max-creators"
                label="Maximum creators"
                type="number"
                min="1"
                step="1"
                value={editValues.max_creators}
                onChange={(event) =>
                  setEditValues((current) => ({ ...current, max_creators: event.target.value }))
                }
              />
              <Input
                id="edit-campaign-start"
                label="Start date"
                type="date"
                value={editValues.start_date}
                onChange={(event) =>
                  setEditValues((current) => ({ ...current, start_date: event.target.value }))
                }
              />
              <Input
                id="edit-campaign-end"
                label="End date"
                type="date"
                value={editValues.end_date}
                onChange={(event) =>
                  setEditValues((current) => ({ ...current, end_date: event.target.value }))
                }
              />
            </div>
            <Input
              id="edit-campaign-audience"
              label="Target audience"
              value={editValues.target_audience}
              onChange={(event) =>
                setEditValues((current) => ({ ...current, target_audience: event.target.value }))
              }
            />
            <fieldset>
              <legend className="mb-2 text-sm font-semibold text-[var(--color-ink)]">Platforms</legend>
              <div className="flex flex-wrap gap-2">
                {platformOptions.map((platform) => {
                  const selected = editValues.platforms.includes(platform)
                  return (
                    <button
                      key={platform}
                      type="button"
                      aria-pressed={selected}
                      onClick={() =>
                        setEditValues((current) => ({
                          ...current,
                          platforms: selected
                            ? current.platforms.filter((item) => item !== platform)
                            : [...current.platforms, platform],
                        }))
                      }
                      className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                        selected
                          ? 'border-[var(--color-action)] bg-[var(--color-action-soft)] text-[var(--color-action-dark)]'
                          : 'border-[var(--color-border)] text-[var(--color-muted)]'
                      }`}
                    >
                      {platform}
                    </button>
                  )
                })}
              </div>
            </fieldset>
            <label className="block">
              <span className="mb-2 block text-sm font-semibold text-[var(--color-ink)]">
                Deliverable requirements
              </span>
              <textarea
                rows={3}
                value={editValues.deliverable_requirements}
                onChange={(event) =>
                  setEditValues((current) => ({
                    ...current,
                    deliverable_requirements: event.target.value,
                  }))
                }
                className="w-full rounded-[var(--radius-md)] border border-[var(--color-border)] px-3.5 py-2.5 text-sm"
              />
            </label>
            <label className="block">
              <span className="mb-2 block text-sm font-semibold text-[var(--color-ink)]">
                Campaign guidelines
              </span>
              <textarea
                rows={3}
                value={editValues.guidelines}
                onChange={(event) =>
                  setEditValues((current) => ({ ...current, guidelines: event.target.value }))
                }
                className="w-full rounded-[var(--radius-md)] border border-[var(--color-border)] px-3.5 py-2.5 text-sm"
              />
            </label>
            <div className="flex justify-end gap-3 border-t border-[var(--color-border)] pt-4">
              <Button
                type="button"
                variant="secondary"
                disabled={isSavingEdit}
                onClick={() => setEditOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" loading={isSavingEdit}>
                Save changes
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {confirmDelete && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-[rgba(15,27,45,0.55)] p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="cancel-campaign-title"
            className="w-full max-w-md rounded-[var(--radius-lg)] bg-white p-6 shadow-[var(--shadow-modal)]"
          >
            <h3 id="cancel-campaign-title" className="text-xl font-bold text-[var(--color-ink)]">
              Cancel this campaign?
            </h3>
            <p className="mt-3 text-sm leading-6 text-[var(--color-muted)]">
              The campaign will be marked as cancelled. Existing collaboration and deliverable
              history stays on record. Pending invitations cannot be accepted, but accepted
              collaborations can continue through their existing workflow.
            </p>
            {cancelError && (
              <p role="alert" className="mt-4 text-sm text-[var(--color-danger)]">
                {cancelError}
              </p>
            )}
            <div className="mt-6 flex justify-end gap-3">
              <Button
                variant="secondary"
                onClick={() => setConfirmDelete(false)}
                disabled={isCancelling}
              >
                Keep campaign
              </Button>
              <Button
                className="bg-[var(--color-danger)] hover:bg-[#912018]"
                disabled={isCancelling}
                onClick={handleCancel}
              >
                {isCancelling ? 'Cancelling…' : 'Cancel campaign'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
