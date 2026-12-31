import { Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'

import { CreatorErrorPanel } from '../../components/creator/CreatorErrorPanel'
import { CreatorLoadingPanel } from '../../components/creator/CreatorLoadingPanel'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import { PaginationControls } from '../../components/ui/PaginationControls'
import { useCreatorResource } from '../../hooks/useCreatorResource'
import { creatorService } from '../../services/creatorService'
import { getApiErrorMessage } from '../../utils/authHelpers'

const emptyItem = {
  title: '',
  description: '',
  category: '',
  platform: '',
  external_url: '',
  image_url: '',
  is_private: false,
  is_published: false,
  media_file: null,
}

export function CreatorPortfolioPage() {
  const [page, setPage] = useState(1)
  const resource = useCreatorResource(
    (signal) => creatorService.getPortfolio({ page }, { signal }),
    [page],
  )
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(emptyItem)
  const [error, setError] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [removingId, setRemovingId] = useState(null)
  const items = creatorService.listData({ data: resource.data })

  const openEditor = (item = null) => {
    setEditing(item)
    setForm(item || emptyItem)
    setError('')
    setOpen(true)
  }

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    setIsSaving(true)
    try {
      if (editing) {
        await creatorService.updatePortfolioItem(editing.id, form)
      } else {
        await creatorService.createPortfolioItem(form)
      }
      setOpen(false)
      if (!editing && page !== 1) {
        setPage(1)
      } else {
        await resource.reload()
      }
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'The portfolio item could not be saved.'))
    } finally {
      setIsSaving(false)
    }
  }

  const remove = async (item) => {
    if (!window.confirm(`Remove "${item.title}" from your portfolio?`)) return
    setError('')
    setRemovingId(item.id)
    try {
      await creatorService.deletePortfolioItem(item.id)
      if (page === 1) {
        await resource.reload()
      } else {
        setPage(1)
      }
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'The portfolio item could not be removed.'))
    } finally {
      setRemovingId(null)
    }
  }

  if (resource.error) return <CreatorErrorPanel message={resource.error} onRetry={resource.reload} />
  if (resource.isLoading) return <CreatorLoadingPanel rows={4} />

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-[var(--color-accent)]">Selected work</p>
          <h2 className="mt-2 text-3xl font-bold text-[var(--color-ink)]">Portfolio</h2>
          <p className="mt-2 text-sm text-[var(--color-muted)]">Present the work that helps advertisers understand your approach.</p>
        </div>
        <Button onClick={() => openEditor()}><Plus size={17} /> Add portfolio item</Button>
      </div>
      {error && !open && <p role="alert" className="mt-5 text-sm text-[var(--color-danger)]">{error}</p>}
      {items.length ? (
        <div className="mt-7 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((item) => (
            <Card key={item.id} className="overflow-hidden">
              {item.image_url && <img src={item.image_url} alt={item.title} className="aspect-[4/3] w-full object-cover" />}
              <div className="p-5">
                <p className="text-xs font-semibold text-[var(--color-accent)]">{item.category} · {item.platform || 'Portfolio'}</p>
                {item.is_private && <p className="mt-2 text-xs font-semibold text-[var(--color-muted)]">Private — connections only</p>}
                {item.is_published && <p className="mt-2 text-xs font-semibold text-[var(--color-success)]">Published</p>}
                <h3 className="mt-2 font-bold text-[var(--color-ink)]">{item.title}</h3>
                <p className="mt-2 line-clamp-3 text-sm leading-6 text-[var(--color-muted)]">{item.description}</p>
                <div className="mt-5 flex gap-2">
                  <Button variant="secondary" className="flex-1" onClick={() => openEditor(item)}>Edit</Button>
                  <Button variant="ghost" onClick={() => remove(item)} disabled={removingId === item.id} aria-label={`Remove ${item.title}`}><Trash2 size={16} /></Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <div className="mt-7 rounded-[var(--radius-lg)] border border-dashed border-[var(--color-border)] bg-white p-10 text-center">
          <h3 className="font-bold text-[var(--color-ink)]">No portfolio items yet</h3>
          <p className="mt-2 text-sm text-[var(--color-muted)]">Add your first project to make your profile more useful to advertisers.</p>
          <Button className="mt-5" onClick={() => openEditor()}>Add portfolio item</Button>
        </div>
      )}
      <PaginationControls data={resource.data} page={page} onPageChange={setPage} />

      {open && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-[rgba(15,27,45,0.55)] p-4">
          <form onSubmit={submit} className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-[var(--radius-lg)] bg-white p-6 shadow-[var(--shadow-modal)]">
            <h3 className="text-xl font-bold text-[var(--color-ink)]">{editing ? 'Edit portfolio item' : 'Add portfolio item'}</h3>
            {error && <p role="alert" className="mt-4 text-sm text-[var(--color-danger)]">{error}</p>}
            <div className="mt-5 space-y-4">
              <Input id="portfolio-title" label="Project title" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} required />
              <Input id="portfolio-category" label="Category" value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} required />
              <Input id="portfolio-platform" label="Platform" value={form.platform} onChange={(event) => setForm({ ...form, platform: event.target.value })} />
              <Input id="portfolio-image" label="Image URL" type="url" value={form.image_url} onChange={(event) => setForm({ ...form, image_url: event.target.value })} />
              <label>
                <span className="mb-2 block text-sm font-semibold">Protected media file</span>
                <input
                  type="file"
                  accept=".jpg,.jpeg,.png,.gif,.mp4,.webm,image/*,video/*"
                  onChange={(event) => setForm({ ...form, media_file: event.target.files?.[0] || null })}
                  className="w-full text-sm"
                />
                <span className="mt-1 block text-xs text-[var(--color-muted)]">Maximum 25 MB. Files are delivered only through authorized media endpoints.</span>
              </label>
              <Input id="portfolio-external" label="External project URL" type="url" value={form.external_url} onChange={(event) => setForm({ ...form, external_url: event.target.value })} />
              <label>
                <span className="mb-2 block text-sm font-semibold">Description</span>
                <textarea rows={4} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} className="w-full rounded-[var(--radius-md)] border border-[var(--color-border)] px-3.5 py-3 text-sm" />
              </label>
              <label className="flex items-start gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={Boolean(form.is_private)}
                  onChange={(event) => setForm({ ...form, is_private: event.target.checked })}
                  className="mt-0.5"
                />
                <span>
                  <span className="block font-semibold">Private portfolio item</span>
                  <span className="text-[var(--color-muted)]">Only approved connections can view this item.</span>
                </span>
              </label>
              <label className="flex items-start gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={Boolean(form.is_published)}
                  onChange={(event) => setForm({ ...form, is_published: event.target.checked })}
                  className="mt-0.5"
                />
                <span>
                  <span className="block font-semibold">Publish this portfolio item</span>
                  <span className="text-[var(--color-muted)]">Only published items appear in authorized public portfolio views.</span>
                </span>
              </label>
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <Button type="button" variant="secondary" onClick={() => setOpen(false)} disabled={isSaving}>Cancel</Button>
              <Button type="submit" disabled={isSaving}>{isSaving ? 'Saving…' : 'Save item'}</Button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
