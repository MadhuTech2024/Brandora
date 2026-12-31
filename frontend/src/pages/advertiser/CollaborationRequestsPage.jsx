import { Plus, Users } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { AdvertiserEmptyState } from '../../components/advertiser/AdvertiserEmptyState'
import { ErrorPanel } from '../../components/advertiser/ErrorPanel'
import { LoadingPanel } from '../../components/advertiser/LoadingPanel'
import { StatusBadge } from '../../components/advertiser/StatusBadge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import { PaginationControls } from '../../components/ui/PaginationControls'
import { Select } from '../../components/ui/Select'
import { useAdvertiserResource } from '../../hooks/useAdvertiserResource'
import { advertiserService } from '../../services/advertiserService'
import { getApiErrorMessage } from '../../utils/authHelpers'
import { messagingService } from '../../services/messagingService'

const statuses = [
  ['', 'All requests'],
  ['PENDING', 'Pending'],
  ['ACCEPTED', 'Accepted'],
  ['REJECTED', 'Rejected'],
  ['IN_PROGRESS', 'In progress'],
  ['SUBMITTED', 'Submitted'],
  ['REVISION_REQUESTED', 'Revision requested'],
  ['COMPLETED', 'Completed'],
]

export function CollaborationRequestsPage() {
  const navigate = useNavigate()
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [campaignPage, setCampaignPage] = useState(1)
  const [creatorPage, setCreatorPage] = useState(1)
  const [campaignOptions, setCampaignOptions] = useState([])
  const [creatorOptions, setCreatorOptions] = useState([])
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({
    campaign_id: '',
    creator_id: '',
    proposed_deliverables: '',
    message: '',
    budget: '',
  })
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [startingConversation, setStartingConversation] = useState(null)
  const requests = useAdvertiserResource(
    (signal) =>
      advertiserService.getCollaborationRequests(
        { status: status || undefined, page },
        { signal },
      ),
    [status, page],
  )
  const campaigns = useAdvertiserResource(
    async (signal) => {
      const response = await advertiserService.getCampaigns(
        { page: campaignPage },
        { signal },
      )
      if (!signal.aborted) {
        const pageItems = advertiserService
          .listData({ data: response })
          .filter((campaign) => campaign.status !== 'CANCELLED')
        setCampaignOptions((current) => {
          const options = new Map(current.map((campaign) => [campaign.id, campaign]))
          pageItems.forEach((campaign) => options.set(campaign.id, campaign))
          return [...options.values()]
        })
      }
      return response
    },
    [campaignPage],
  )
  const creators = useAdvertiserResource(
    async (signal) => {
      const response = await advertiserService.getCreators(
        { page: creatorPage },
        { signal },
      )
      if (!signal.aborted) {
        const pageItems = advertiserService.listData({ data: response })
        setCreatorOptions((current) => {
          const options = new Map(current.map((creator) => [creator.id, creator]))
          pageItems.forEach((creator) => options.set(creator.id, creator))
          return [...options.values()]
        })
      }
      return response
    },
    [creatorPage],
  )
  const items = advertiserService.listData({ data: requests.data })

  const submit = async (event) => {
    event.preventDefault()
    setIsSubmitting(true)
    setError('')
    try {
      await advertiserService.createCollaborationRequest({
        ...form,
        campaign_id: Number(form.campaign_id),
        creator_id: Number(form.creator_id),
        budget: form.budget ? Number(form.budget) : null,
      })
      setOpen(false)
      setForm({ campaign_id: '', creator_id: '', proposed_deliverables: '', message: '', budget: '' })
      if (page === 1) {
        await requests.reload()
      } else {
        setPage(1)
      }
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'The collaboration request could not be created.'))
    } finally {
      setIsSubmitting(false)
    }
  }

  const openConversation = async (request) => {
    if (startingConversation) return
    setStartingConversation(request.id)
    setError('')
    try {
      const conversation = await messagingService.createConversation({
        collaboration_id: request.id,
      })
      navigate(`/advertiser/messages/${conversation.id}`)
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'A conversation could not be opened.'))
    } finally {
      setStartingConversation(null)
    }
  }

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-[var(--color-action)]">Collaboration management</p>
          <h2 className="mt-2 text-3xl font-bold text-[var(--color-ink)]">Collaboration requests</h2>
          <p className="mt-2 text-sm text-[var(--color-muted)]">Track requests from first brief to completion.</p>
        </div>
        <Button onClick={() => {
          setError('')
          setOpen(true)
        }}><Plus size={17} /> New request</Button>
      </div>
      <div className="mt-7 max-w-xs">
        <Select id="request-status" label="Filter status" value={status} onChange={(event) => {
          setStatus(event.target.value)
          setPage(1)
        }}>
          {statuses.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </Select>
      </div>
      <div className="mt-5">
        {requests.error ? (
          <ErrorPanel message={requests.error} onRetry={requests.reload} />
        ) : requests.isLoading ? (
          <LoadingPanel rows={4} />
        ) : items.length ? (
          <div className="space-y-4">
            {items.map((request) => (
              <Card key={request.id} className="p-5">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="flex items-center gap-3">
                      <h3 className="font-bold text-[var(--color-ink)]">{request.creator.display_name}</h3>
                      <StatusBadge status={request.status} />
                    </div>
                    <p className="mt-1 text-sm text-[var(--color-muted)]">{request.campaign_title}</p>
                    <p className="mt-3 text-sm leading-6 text-[var(--color-muted)]">{request.proposed_deliverables}</p>
                  </div>
                  <div className="shrink-0 text-left sm:text-right">
                    <p className="text-sm font-bold text-[var(--color-ink)]">{request.budget ? `$${Number(request.budget).toLocaleString()}` : 'Budget not set'}</p>
                    <p className="mt-1 text-xs text-[var(--color-muted)]">{new Date(request.created_at).toLocaleDateString()}</p>
                  </div>
                </div>
                {[
                  'ACCEPTED',
                  'IN_PROGRESS',
                  'SUBMITTED',
                  'REVISION_REQUESTED',
                ].includes(request.status) && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="mt-4"
                    onClick={() => openConversation(request)}
                    disabled={startingConversation === request.id}
                  >
                    {startingConversation === request.id ? 'Opening…' : 'Message creator'}
                  </Button>
                )}
                {request.status === 'COMPLETED' && (
                  <div className="mt-4 rounded-[var(--radius-md)] bg-[var(--color-surface-subtle)] p-4">
                    <p role="status" className="text-sm font-semibold text-[var(--color-ink)]">
                      {request.review_eligibility === 'ELIGIBLE'
                        ? 'Eligible to review this collaboration'
                        : request.review_eligibility === 'SUBMITTED'
                          ? 'Your review has been submitted'
                          : 'Review eligibility is unavailable'}
                    </p>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="mt-3 w-full"
                      onClick={() => navigate(`/advertiser/reviews?collaboration=${request.id}`)}
                    >
                      {request.review_eligibility === 'ELIGIBLE' ? 'Write review' : 'View reviews'}
                    </Button>
                  </div>
                )}
              </Card>
            ))}
          </div>
        ) : (
          <AdvertiserEmptyState icon={Users} title="No collaboration requests" description="Create a request when you have a campaign and creator ready to collaborate." action={<Button onClick={() => setOpen(true)}>New request</Button>} />
        )}
      </div>
      {!requests.error && !requests.isLoading && (
        <PaginationControls data={requests.data} page={page} onPageChange={setPage} />
      )}

      {open && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-[rgba(15,27,45,0.55)] p-4">
          <form onSubmit={submit} className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-[var(--radius-lg)] bg-white p-6 shadow-[var(--shadow-modal)]">
            <h3 className="text-xl font-bold text-[var(--color-ink)]">Create collaboration request</h3>
            <p className="mt-2 text-sm text-[var(--color-muted)]">The request will be sent through the authenticated API.</p>
            {error && <p role="alert" className="mt-4 rounded-[var(--radius-md)] bg-[var(--color-danger-soft)] p-3 text-sm text-[var(--color-danger)]">{error}</p>}
            <div className="mt-5 space-y-4">
              <Select id="request-campaign" label="Campaign" value={form.campaign_id} onChange={(event) => setForm({...form,campaign_id:event.target.value})} required>
                <option value="">{campaigns.isLoading && campaignOptions.length === 0 ? 'Loading campaigns…' : 'Select campaign'}</option>
                {campaignOptions.map((campaign) => <option key={campaign.id} value={campaign.id}>{campaign.title}</option>)}
              </Select>
              {campaigns.error ? (
                <p role="alert" className="text-sm text-[var(--color-danger)]">
                  {campaigns.error}{' '}
                  <button type="button" className="font-semibold underline" onClick={campaigns.reload}>Retry</button>
                </p>
              ) : campaigns.data?.next ? (
                <Button type="button" variant="ghost" size="sm" disabled={campaigns.isLoading} onClick={() => setCampaignPage((current) => current + 1)}>
                  {campaigns.isLoading ? 'Loading…' : 'Load more campaigns'}
                </Button>
              ) : null}
              <Select id="request-creator" label="Creator" value={form.creator_id} onChange={(event) => setForm({...form,creator_id:event.target.value})} required>
                <option value="">{creators.isLoading && creatorOptions.length === 0 ? 'Loading creators…' : 'Select creator'}</option>
                {creatorOptions.map((creator) => <option key={creator.id} value={creator.id}>{creator.display_name}</option>)}
              </Select>
              {creators.error ? (
                <p role="alert" className="text-sm text-[var(--color-danger)]">
                  {creators.error}{' '}
                  <button type="button" className="font-semibold underline" onClick={creators.reload}>Retry</button>
                </p>
              ) : creators.data?.next ? (
                <Button type="button" variant="ghost" size="sm" disabled={creators.isLoading} onClick={() => setCreatorPage((current) => current + 1)}>
                  {creators.isLoading ? 'Loading…' : 'Load more creators'}
                </Button>
              ) : null}
              <label>
                <span className="mb-2 block text-sm font-semibold">Proposed deliverables</span>
                <textarea required rows={4} value={form.proposed_deliverables} onChange={(event)=>setForm({...form,proposed_deliverables:event.target.value})} className="w-full rounded-[var(--radius-md)] border border-[var(--color-border)] px-3.5 py-3 text-sm" />
              </label>
              <Input id="request-budget" label="Proposed budget (USD)" type="number" min="0" value={form.budget} onChange={(event)=>setForm({...form,budget:event.target.value})} />
              <label>
                <span className="mb-2 block text-sm font-semibold">Message</span>
                <textarea rows={3} value={form.message} onChange={(event)=>setForm({...form,message:event.target.value})} className="w-full rounded-[var(--radius-md)] border border-[var(--color-border)] px-3.5 py-3 text-sm" />
              </label>
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <Button type="button" variant="secondary" onClick={() => setOpen(false)} disabled={isSubmitting}>Cancel</Button>
              <Button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Submitting…' : 'Send request'}</Button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
