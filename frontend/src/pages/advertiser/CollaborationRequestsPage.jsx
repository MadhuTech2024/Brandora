import { Plus, Users } from 'lucide-react'
import { useState } from 'react'

import { AdvertiserEmptyState } from '../../components/advertiser/AdvertiserEmptyState'
import { ErrorPanel } from '../../components/advertiser/ErrorPanel'
import { LoadingPanel } from '../../components/advertiser/LoadingPanel'
import { StatusBadge } from '../../components/advertiser/StatusBadge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { useAdvertiserResource } from '../../hooks/useAdvertiserResource'
import { advertiserService } from '../../services/advertiserService'
import { normalizeApiErrors } from '../../utils/authHelpers'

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
  const [status, setStatus] = useState('')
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
  const requests = useAdvertiserResource(
    () => advertiserService.getCollaborationRequests({ status: status || undefined }),
    [status],
  )
  const campaigns = useAdvertiserResource(() => advertiserService.getCampaigns({ page_size: 100 }), [])
  const creators = useAdvertiserResource(() => advertiserService.getCreators({ page_size: 100 }), [])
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
      requests.reload()
    } catch (requestError) {
      setError(normalizeApiErrors(requestError).form)
    } finally {
      setIsSubmitting(false)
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
        <Button onClick={() => setOpen(true)}><Plus size={17} /> New request</Button>
      </div>
      <div className="mt-7 max-w-xs">
        <Select id="request-status" label="Filter status" value={status} onChange={(event) => setStatus(event.target.value)}>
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
              </Card>
            ))}
          </div>
        ) : (
          <AdvertiserEmptyState icon={Users} title="No collaboration requests" description="Create a request when you have a campaign and creator ready to collaborate." action={<Button onClick={() => setOpen(true)}>New request</Button>} />
        )}
      </div>

      {open && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-[rgba(15,27,45,0.55)] p-4">
          <form onSubmit={submit} className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-[var(--radius-lg)] bg-white p-6 shadow-[var(--shadow-modal)]">
            <h3 className="text-xl font-bold text-[var(--color-ink)]">Create collaboration request</h3>
            <p className="mt-2 text-sm text-[var(--color-muted)]">The request will be sent through the authenticated API.</p>
            {error && <p role="alert" className="mt-4 rounded-[var(--radius-md)] bg-[var(--color-danger-soft)] p-3 text-sm text-[var(--color-danger)]">{error}</p>}
            <div className="mt-5 space-y-4">
              <Select id="request-campaign" label="Campaign" value={form.campaign_id} onChange={(event) => setForm({...form,campaign_id:event.target.value})} required>
                <option value="">Select campaign</option>
                {advertiserService.listData({data: campaigns.data}).map((campaign) => <option key={campaign.id} value={campaign.id}>{campaign.title}</option>)}
              </Select>
              <Select id="request-creator" label="Creator" value={form.creator_id} onChange={(event) => setForm({...form,creator_id:event.target.value})} required>
                <option value="">Select creator</option>
                {advertiserService.listData({data: creators.data}).map((creator) => <option key={creator.id} value={creator.id}>{creator.display_name}</option>)}
              </Select>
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
              <Button type="button" variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Submitting…' : 'Send request'}</Button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
