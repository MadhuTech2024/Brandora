import { useEffect, useState } from 'react'
import { Search, ShieldAlert } from 'lucide-react'

import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { moderationService } from '../../services/moderationService'
import { getApiErrorMessage } from '../../utils/authHelpers'

const actionOptions = [
  ['WARN_USER', 'Warn user'],
  ['SUSPEND_USER', 'Suspend user'],
  ['REINSTATE_USER', 'Reinstate user'],
  ['HIDE_PORTFOLIO', 'Hide portfolio item'],
  ['RESTORE_PORTFOLIO', 'Restore portfolio item'],
  ['HIDE_REVIEW', 'Hide review'],
  ['RESTORE_REVIEW', 'Restore review'],
  ['RESTRICT_CAMPAIGN', 'Restrict campaign'],
  ['RESTORE_CAMPAIGN', 'Restore campaign'],
]

export function ModerationWorkspacePage() {
  const [overview, setOverview] = useState(null)
  const [reports, setReports] = useState([])
  const [selected, setSelected] = useState(null)
  const [statusFilter, setStatusFilter] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [search, setSearch] = useState('')
  const [reason, setReason] = useState('')
  const [actionType, setActionType] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      const [overviewData, reportData] = await Promise.all([
        moderationService.getOverview(),
        moderationService.getReports({
          status: statusFilter || undefined,
          category: categoryFilter || undefined,
          search: search || undefined,
        }),
      ])
      setOverview(overviewData)
      setReports(reportData.results || [])
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Moderation information could not be loaded.'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    Promise.all([
      moderationService.getOverview(),
      moderationService.getReports(),
    ])
      .then(([overviewData, reportData]) => {
        if (!active) return
        setOverview(overviewData)
        setReports(reportData.results || [])
        setLoading(false)
      })
      .catch((requestError) => {
        if (!active) return
        setError(getApiErrorMessage(requestError, 'Moderation information could not be loaded.'))
        setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const openReport = async (report) => {
    setError('')
    try {
      setSelected(await moderationService.getReport(report.id))
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'The report could not be loaded.'))
    }
  }

  const applyAction = async (event) => {
    event.preventDefault()
    if (!selected || !actionType) {
      setError('Select a moderation action.')
      return
    }
    if (!reason.trim()) {
      setError('A reason is required before applying a moderation action.')
      return
    }
    setError('')
    setSuccess('')
    try {
      await moderationService.applyAction({
        action_type: actionType,
        target_type: selected.target_type,
        target_id: selected.target_id,
        reason,
        report: selected.id,
      })
      setSuccess('Moderation action applied and recorded.')
      setReason('')
      setActionType('')
      await load()
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'The moderation action could not be applied.'))
    }
  }

  const resolve = async (dismiss = false) => {
    if (!selected) return
    if (!reason.trim()) {
      setError('A resolution reason is required.')
      return
    }
    setError('')
    try {
      if (dismiss) {
        await moderationService.dismissReport(selected.id, { reason })
      } else {
        await moderationService.resolveReport(selected.id, { reason, notes: reason })
      }
      setSuccess(dismiss ? 'Report dismissed.' : 'Report resolved.')
      setReason('')
      setSelected(null)
      await load()
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'The report decision could not be saved.'))
    }
  }

  return (
    <div className="mx-auto max-w-6xl">
      <p className="text-sm font-semibold text-[var(--color-accent)]">Governance</p>
      <h2 className="mt-2 text-3xl font-bold text-[var(--color-ink)]">Moderation workspace</h2>
      {error && <p role="alert" className="mt-5 text-sm text-[var(--color-danger)]">{error}</p>}
      {success && <p role="status" className="mt-5 text-sm font-semibold text-[var(--color-success)]">{success}</p>}
      {loading ? (
        <Card className="mt-7 p-6 text-sm text-[var(--color-muted)]">Loading moderation records…</Card>
      ) : (
        <>
          {overview && (
            <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                ['Pending reports', overview.pending_reports],
                ['Under review', overview.under_review_reports],
                ['Suspended users', overview.suspended_users],
                ['Open appeals', overview.open_appeals],
              ].map(([label, value]) => (
                <Card key={label} className="p-5">
                  <ShieldAlert size={18} className="text-[var(--color-action)]" />
                  <p className="mt-4 text-2xl font-bold text-[var(--color-ink)]">{value}</p>
                  <p className="mt-1 text-sm text-[var(--color-muted)]">{label}</p>
                </Card>
              ))}
            </div>
          )}
          <Card className="mt-7 p-5">
            <div className="grid gap-3 md:grid-cols-[1fr_180px_180px]">
              <label>
                <span className="mb-2 block text-sm font-semibold">Search</span>
                <div className="relative">
                  <Search size={16} className="absolute left-3 top-3 text-[var(--color-muted)]" />
                  <input value={search} onChange={(event) => setSearch(event.target.value)} className="h-10 w-full rounded-[var(--radius-md)] border border-[var(--color-border)] pl-9 pr-3 text-sm" />
                </div>
              </label>
              <label>
                <span className="mb-2 block text-sm font-semibold">Status</span>
                <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="h-10 w-full rounded-[var(--radius-md)] border border-[var(--color-border)] px-3 text-sm">
                  <option value="">All</option>
                  <option value="PENDING">Pending</option>
                  <option value="UNDER_REVIEW">Under review</option>
                  <option value="RESOLVED">Resolved</option>
                  <option value="DISMISSED">Dismissed</option>
                </select>
              </label>
              <label>
                <span className="mb-2 block text-sm font-semibold">Category</span>
                <select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)} className="h-10 w-full rounded-[var(--radius-md)] border border-[var(--color-border)] px-3 text-sm">
                  <option value="">All</option>
                  <option value="SPAM">Spam</option>
                  <option value="HARASSMENT">Harassment</option>
                  <option value="MISLEADING">Misleading</option>
                  <option value="FRAUD">Fraud</option>
                  <option value="INAPPROPRIATE">Inappropriate</option>
                  <option value="OTHER">Other</option>
                </select>
              </label>
            </div>
            <Button type="button" className="mt-4" onClick={load}>Apply filters</Button>
          </Card>
          <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_420px]">
            <Card className="p-5">
              <h3 className="font-bold text-[var(--color-ink)]">Reports inbox</h3>
              {reports.length ? (
                <div className="mt-4 divide-y divide-[var(--color-border)]">
                  {reports.map((report) => (
                    <button key={report.id} type="button" onClick={() => openReport(report)} className="flex w-full items-start justify-between gap-4 py-4 text-left">
                      <div>
                        <p className="text-sm font-semibold text-[var(--color-ink)]">{report.category}</p>
                        <p className="mt-1 text-xs text-[var(--color-muted)]">{report.target_type} #{report.target_id}</p>
                      </div>
                      <span className="rounded-full bg-[var(--color-surface-subtle)] px-2 py-1 text-xs">{report.status}</span>
                    </button>
                  ))}
                </div>
              ) : <p className="mt-4 text-sm text-[var(--color-muted)]">No reports match the filters.</p>}
            </Card>
            {selected && (
              <Card className="p-5">
                <h3 className="font-bold text-[var(--color-ink)]">Report #{selected.id}</h3>
                <p className="mt-3 text-sm leading-6 text-[var(--color-muted)]">{selected.description || 'No description supplied.'}</p>
                <div className="mt-4 rounded-[var(--radius-md)] bg-[var(--color-surface-subtle)] p-3 text-xs">
                  Evidence: {selected.target_type} #{selected.target_id}
                </div>
                {selected.evidence?.target_type === 'REVIEW' && selected.evidence.exists && (
                  <div className="mt-3 rounded-[var(--radius-md)] border border-[var(--color-border)] p-3">
                    <p className="text-xs font-semibold text-[var(--color-ink)]">
                      {selected.evidence.reviewer_name} · {selected.evidence.review_direction?.replaceAll('_', ' ')}
                    </p>
                    <p className="mt-2 text-sm text-[var(--color-muted)]">
                      Rating: {selected.evidence.rating}/5 · {selected.evidence.moderation_status}
                    </p>
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[var(--color-ink)]">
                      {selected.evidence.feedback || 'No written feedback.'}
                    </p>
                  </div>
                )}
                <label className="mt-5 block">
                  <span className="mb-2 block text-sm font-semibold">Moderation action</span>
                  <select value={actionType} onChange={(event) => setActionType(event.target.value)} className="h-10 w-full rounded-[var(--radius-md)] border border-[var(--color-border)] px-3 text-sm">
                    <option value="">Choose action</option>
                    {actionOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </label>
                <label className="mt-4 block">
                  <span className="mb-2 block text-sm font-semibold">Required reason</span>
                  <textarea rows={4} value={reason} onChange={(event) => setReason(event.target.value)} className="w-full rounded-[var(--radius-md)] border border-[var(--color-border)] px-3 py-2 text-sm" />
                </label>
                <form onSubmit={applyAction} className="mt-4 space-y-2">
                  <Button type="submit" className="w-full">Apply action</Button>
                  <Button type="button" variant="secondary" className="w-full" onClick={() => resolve(false)}>Resolve report</Button>
                  <Button type="button" variant="secondary" className="w-full" onClick={() => resolve(true)}>Dismiss report</Button>
                </form>
              </Card>
            )}
          </div>
        </>
      )}
    </div>
  )
}
