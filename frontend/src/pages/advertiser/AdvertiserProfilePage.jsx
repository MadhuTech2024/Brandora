import { useState } from 'react'

import { ErrorPanel } from '../../components/advertiser/ErrorPanel'
import { LoadingPanel } from '../../components/advertiser/LoadingPanel'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import { useAdvertiserResource } from '../../hooks/useAdvertiserResource'
import { advertiserService } from '../../services/advertiserService'

export function AdvertiserProfilePage() {
  const resource = useAdvertiserResource(() => advertiserService.getAdvertiserProfile(), [])
  const [draft, setDraft] = useState(null)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')

  const values = draft || resource.data || {}
  const update = (field, value) => {
    setDraft({ ...values, [field]: value })
    setSaved(false)
  }

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    try {
      const updated = await advertiserService.updateAdvertiserProfile(values)
      setDraft(updated)
      setSaved(true)
    } catch (requestError) {
      setError(requestError.response?.data?.business_name || 'The profile could not be saved.')
    }
  }

  if (resource.error) return <ErrorPanel message={resource.error} onRetry={resource.reload} />
  if (resource.isLoading) return <LoadingPanel rows={4} />

  return (
    <div className="mx-auto max-w-4xl">
      <div>
        <p className="text-sm font-semibold text-[var(--color-action)]">Business identity</p>
        <h2 className="mt-2 text-3xl font-bold text-[var(--color-ink)]">Business profile</h2>
        <p className="mt-2 text-sm text-[var(--color-muted)]">Manage the information attached to your advertiser account.</p>
      </div>
      <Card className="mt-7 p-5 sm:p-6">
        <form onSubmit={submit}>
          {error && <p role="alert" className="mb-5 text-sm text-[var(--color-danger)]">{error}</p>}
          {saved && <p role="status" className="mb-5 text-sm font-semibold text-[var(--color-success)]">Profile saved.</p>}
          <div className="grid gap-5 sm:grid-cols-2">
            {[
              ['business_name', 'Business name'],
              ['contact_name', 'Contact person'],
              ['business_email', 'Business email'],
              ['website', 'Website'],
              ['industry', 'Industry'],
              ['location', 'Location'],
              ['logo_url', 'Logo URL'],
            ].map(([field, label]) => (
              <Input key={field} id={`profile-${field}`} label={label} type={field === 'business_email' ? 'email' : 'text'} value={values[field] || ''} onChange={(event) => update(field, event.target.value)} />
            ))}
            <label className="sm:col-span-2">
              <span className="mb-2 block text-sm font-semibold">Description</span>
              <textarea rows={5} value={values.description || ''} onChange={(event) => update('description', event.target.value)} className="w-full rounded-[var(--radius-md)] border border-[var(--color-border)] px-3.5 py-3 text-sm" />
            </label>
          </div>
          <Button type="submit" className="mt-6">Save profile</Button>
        </form>
      </Card>
    </div>
  )
}
