import { useState } from 'react'

import { CreatorErrorPanel } from '../../components/creator/CreatorErrorPanel'
import { CreatorLoadingPanel } from '../../components/creator/CreatorLoadingPanel'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import { useCreatorResource } from '../../hooks/useCreatorResource'
import { creatorService } from '../../services/creatorService'

const categoryOptions = ['Technology', 'Fashion', 'Beauty', 'Fitness', 'Food', 'Travel', 'Lifestyle', 'Gaming']
const platformOptions = ['Instagram', 'TikTok', 'YouTube']

export function CreatorProfilePage() {
  const resource = useCreatorResource(() => creatorService.getProfile(), [])
  const [draft, setDraft] = useState(null)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')
  const values = draft || resource.data || {}

  const update = (field, value) => {
    setDraft({ ...values, [field]: value })
    setSaved(false)
  }

  const toggleOption = (field, option) => {
    const current = values[field] || []
    update(
      field,
      current.includes(option)
        ? current.filter((item) => item !== option)
        : [...current, option],
    )
  }

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    try {
      const updated = await creatorService.updateProfile(values)
      setDraft(updated)
      setSaved(true)
    } catch (requestError) {
      setError(requestError.response?.data?.detail || 'Your profile could not be saved.')
    }
  }

  if (resource.error) return <CreatorErrorPanel message={resource.error} onRetry={resource.reload} />
  if (resource.isLoading) return <CreatorLoadingPanel rows={5} />

  return (
    <div className="mx-auto max-w-5xl">
      <div>
        <p className="text-sm font-semibold text-[var(--color-accent)]">Public creator identity</p>
        <h2 className="mt-2 text-3xl font-bold text-[var(--color-ink)]">My profile</h2>
        <p className="mt-2 text-sm text-[var(--color-muted)]">
          Keep the information advertisers use to evaluate your work and audience.
        </p>
      </div>
      <Card className="mt-7 p-5 sm:p-6">
        <form onSubmit={submit}>
          {error && <p role="alert" className="mb-5 text-sm text-[var(--color-danger)]">{error}</p>}
          {saved && <p role="status" className="mb-5 text-sm font-semibold text-[var(--color-success)]">Profile saved.</p>}
          <div className="grid gap-5 sm:grid-cols-2">
            <Input id="creator-display-name" label="Display name" value={values.creator_display_name || ''} onChange={(event) => update('creator_display_name', event.target.value)} />
            <Input id="creator-location" label="Location" value={values.location || ''} onChange={(event) => update('location', event.target.value)} />
            <Input id="creator-audience" label="Audience size" type="number" min="0" value={values.audience_size || ''} onChange={(event) => update('audience_size', Number(event.target.value))} />
            <Input id="creator-price" label="Starting price (USD)" type="number" min="0" step="0.01" value={values.starting_price || ''} onChange={(event) => update('starting_price', event.target.value)} />
            <Input id="creator-image" label="Profile image URL" type="url" value={values.image_url || ''} onChange={(event) => update('image_url', event.target.value)} className="sm:col-span-2" />
            <label className="sm:col-span-2">
              <span className="mb-2 block text-sm font-semibold">Bio</span>
              <textarea rows={5} value={values.bio || ''} onChange={(event) => update('bio', event.target.value)} className="w-full rounded-[var(--radius-md)] border border-[var(--color-border)] px-3.5 py-3 text-sm" />
            </label>
          </div>
          <fieldset className="mt-6">
            <legend className="text-sm font-semibold">Categories</legend>
            <div className="mt-3 flex flex-wrap gap-2">
              {categoryOptions.map((option) => (
                <button key={option} type="button" aria-pressed={(values.categories || []).includes(option)} onClick={() => toggleOption('categories', option)} className={`rounded-full border px-3 py-1.5 text-sm font-semibold ${(values.categories || []).includes(option) ? 'border-[var(--color-accent)] bg-[var(--color-accent-soft)] text-[#197668]' : 'border-[var(--color-border)] text-[var(--color-muted)]'}`}>
                  {option}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset className="mt-6">
            <legend className="text-sm font-semibold">Platforms</legend>
            <div className="mt-3 flex flex-wrap gap-2">
              {platformOptions.map((option) => (
                <button key={option} type="button" aria-pressed={(values.platforms || []).includes(option)} onClick={() => toggleOption('platforms', option)} className={`rounded-full border px-3 py-1.5 text-sm font-semibold ${(values.platforms || []).includes(option) ? 'border-[var(--color-accent)] bg-[var(--color-accent-soft)] text-[#197668]' : 'border-[var(--color-border)] text-[var(--color-muted)]'}`}>
                  {option}
                </button>
              ))}
            </div>
          </fieldset>
          <Button type="submit" className="mt-7">Save profile</Button>
        </form>
      </Card>
    </div>
  )
}
