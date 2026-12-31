import { Edit3, Globe2, MapPin, ShieldCheck, Sparkles, Users } from 'lucide-react'
import { useState } from 'react'
import { Link, useInRouterContext } from 'react-router-dom'

import { CreatorErrorPanel } from '../../components/creator/CreatorErrorPanel'
import { CreatorLoadingPanel } from '../../components/creator/CreatorLoadingPanel'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import { Modal } from '../../components/ui/Modal'
import { PageHeader } from '../../components/ui/PageHeader'
import { useCreatorResource } from '../../hooks/useCreatorResource'
import { useLocale } from '../../i18n/useLocale'
import { creatorService } from '../../services/creatorService'
import { getApiErrorMessage } from '../../utils/authHelpers'

const categoryOptions = [
  'Technology',
  'Fashion',
  'Beauty',
  'Fitness',
  'Food',
  'Travel',
  'Lifestyle',
  'Gaming',
]
const platformOptions = ['Instagram', 'TikTok', 'YouTube']

export function CreatorProfilePage() {
  const { setLanguage } = useLocale()
  const resource = useCreatorResource((signal) => creatorService.getProfile({ signal }), [])
  const portfolio = useCreatorResource(
    (signal) =>
      typeof creatorService.getPortfolio === 'function'
        ? creatorService.getPortfolio({ page: 1 }, { signal })
        : Promise.resolve({ results: [] }),
    [],
  )
  const inRouter = useInRouterContext()
  const [draft, setDraft] = useState(null)
  const [isEditing, setIsEditing] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [isUploadingImage, setIsUploadingImage] = useState(false)
  const [imagePreview, setImagePreview] = useState('')
  const [imageError, setImageError] = useState('')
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

  const uploadImage = async (event) => {
    const file = event.target.files?.[0]
    if (!file) return
    setImageError('')
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setImageError('Choose a JPEG, PNG, or WebP image.')
      return
    }
    if (file.size > 10 * 1024 * 1024) {
      setImageError('The image must be no more than 10 MB.')
      return
    }
    setImagePreview(URL.createObjectURL(file))
    setIsUploadingImage(true)
    try {
      const updated = await creatorService.uploadProfileImage(file)
      resource.setData(updated)
      setDraft(updated)
      setImagePreview(updated.profile_image_url || updated.image_url || '')
    } catch (requestError) {
      setImagePreview('')
      setImageError(getApiErrorMessage(requestError, 'The profile image could not be uploaded.'))
    } finally {
      setIsUploadingImage(false)
    }
  }

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    setIsSaving(true)
    try {
      const updated = await creatorService.updateProfile(values)
      setDraft(updated)
      resource.setData(updated)
      if (updated.preferred_language) await setLanguage(updated.preferred_language)
      setSaved(true)
      setIsEditing(false)
      setDraft(null)
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Your profile could not be saved.'))
    } finally {
      setIsSaving(false)
    }
  }

  if (resource.error) return <CreatorErrorPanel message={resource.error} onRetry={resource.reload} />
  if (resource.isLoading) return <CreatorLoadingPanel rows={5} />

  const profile = resource.data || {}
  const portfolioItems = creatorService.listData
    ? creatorService.listData({ data: portfolio.data })
    : portfolio.data?.results ?? []

  return (
    <div className="mx-auto max-w-5xl space-y-7">
      <PageHeader
        eyebrow="Public creator identity"
        eyebrowTone="accent"
        title="My profile"
        description="Present your creative identity, audience reach, and portfolio to brands."
        actions={
          <Button
            type="button"
            onClick={() => {
              setDraft({ ...profile })
              setError('')
              setImageError('')
              setSaved(false)
              setIsEditing(true)
            }}
          >
            <Edit3 size={16} /> Edit profile
          </Button>
        }
      />

      {saved && (
        <p
          role="status"
          className="rounded-[var(--radius-md)] border border-[var(--color-success)]/20 bg-[var(--color-success-soft)] px-4 py-3 text-sm font-semibold text-[var(--color-success)]"
        >
          Your profile changes have been saved.
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
        <Card className="p-6 text-center">
          {profile.image_url ? (
            <img
              src={profile.image_url}
              alt={`${profile.creator_display_name || 'Creator'} profile`}
              className="mx-auto aspect-square w-40 rounded-[var(--radius-xl)] border border-[var(--color-border)] object-cover shadow-xs"
            />
          ) : (
            <div className="mx-auto grid aspect-square w-40 place-items-center rounded-[var(--radius-xl)] bg-[var(--color-accent-soft)] text-5xl font-extrabold text-[var(--color-accent)]">
              {(profile.creator_display_name || 'C').charAt(0).toUpperCase()}
            </div>
          )}
          <h3 className="mt-4 text-xl font-bold text-[var(--color-ink)]">
            {profile.creator_display_name || 'Creator'}
          </h3>
          <p className="mt-1 inline-flex items-center gap-1.5 text-sm text-[var(--color-muted)]">
            <MapPin size={14} /> {profile.location || 'Location not provided'}
          </p>
          <div className="mt-4 flex justify-center gap-2">
            <Badge variant={profile.visibility === 'PUBLIC' ? 'accent' : 'neutral'}>
              <ShieldCheck size={12} className="mr-1" />
              {profile.visibility || 'PRIVATE'} profile
            </Badge>
          </div>
          {profile.niche && (
            <p className="mt-3 text-xs font-semibold text-[var(--color-action)]">{profile.niche}</p>
          )}
        </Card>

        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <Card className="p-5">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                <Users size={14} className="text-[var(--color-accent)]" /> Audience size
              </div>
              <p className="mt-2 text-2xl font-extrabold text-[var(--color-ink)]">
                {profile.audience_size?.toLocaleString?.() || 0}
              </p>
            </Card>
            <Card className="p-5">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                <Sparkles size={14} className="text-[var(--color-action)]" /> Starting price
              </div>
              <p className="mt-2 text-2xl font-extrabold text-[var(--color-ink)]">
                ${profile.starting_price || '0.00'}
              </p>
            </Card>
          </div>

          <Card className="p-6">
            <h3 className="font-bold text-[var(--color-ink)]">About</h3>
            <p className="mt-2.5 text-sm leading-7 text-[var(--color-muted)]">
              {profile.bio || 'No bio added yet.'}
            </p>

            <dl className="mt-6 grid gap-5 border-t border-[var(--color-border)] pt-5 sm:grid-cols-2">
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                  Platforms
                </dt>
                <dd className="mt-2 flex flex-wrap gap-1.5">
                  {profile.platforms?.length ? (
                    profile.platforms.map((platform) => (
                      <Badge key={platform} variant="action">
                        {platform}
                      </Badge>
                    ))
                  ) : (
                    <span className="text-sm text-[var(--color-muted)]">Not provided</span>
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                  Categories
                </dt>
                <dd className="mt-2 flex flex-wrap gap-1.5">
                  {profile.categories?.length ? (
                    profile.categories.map((category) => (
                      <Badge key={category} variant="accent">
                        {category}
                      </Badge>
                    ))
                  ) : (
                    <span className="text-sm text-[var(--color-muted)]">Not provided</span>
                  )}
                </dd>
              </div>
              <div>
                <dt className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                  <Globe2 size={13} /> Languages
                </dt>
                <dd className="mt-1.5 text-sm text-[var(--color-ink)]">
                  {profile.languages?.join(', ') || 'Not provided'}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                  Skills
                </dt>
                <dd className="mt-1.5 text-sm text-[var(--color-ink)]">
                  {profile.skills?.join(', ') || 'Not provided'}
                </dd>
              </div>
            </dl>
          </Card>

          <Card className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-[var(--color-ink)]">Portfolio</h3>
                <p className="mt-0.5 text-xs text-[var(--color-muted)]">
                  Showcase work attached to your creator profile
                </p>
              </div>
              {inRouter ? (
                <Link
                  to="/creator/portfolio"
                  className="text-sm font-semibold text-[var(--color-action)] hover:underline"
                >
                  Manage portfolio
                </Link>
              ) : (
                <a
                  href="/creator/portfolio"
                  className="text-sm font-semibold text-[var(--color-action)] hover:underline"
                >
                  Manage portfolio
                </a>
              )}
            </div>
            {portfolioItems.length ? (
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {portfolioItems.slice(0, 4).map((item) => (
                  <div
                    key={item.id}
                    className="rounded-[var(--radius-md)] border border-[var(--color-border)] p-3.5"
                  >
                    <p className="font-semibold text-[var(--color-ink)]">{item.title}</p>
                    {item.description && (
                      <p className="mt-1 line-clamp-2 text-xs text-[var(--color-muted)]">
                        {item.description}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-4 text-sm text-[var(--color-muted)]">
                No portfolio items added yet.
              </p>
            )}
          </Card>
        </div>
      </div>

      <Modal
        open={isEditing}
        onClose={() => {
          if (isSaving) return
          setDraft(null)
          setError('')
          setIsEditing(false)
        }}
        title="Edit creator profile"
        description="Update your public details, pricing, categories, and profile photo."
      >
        <form onSubmit={submit} className="space-y-5">
          {error && (
            <p
              role="alert"
              className="rounded-[var(--radius-md)] bg-[var(--color-danger-soft)] px-4 py-3 text-sm text-[var(--color-danger)]"
            >
              {error}
            </p>
          )}
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <span className="mb-2 block text-sm font-semibold text-[var(--color-ink)]">
                Profile image
              </span>
              <div className="flex flex-wrap items-center gap-4">
                {(imagePreview || profile.image_url) && (
                  <img
                    src={imagePreview || profile.image_url}
                    alt="Profile preview"
                    className="h-24 w-24 rounded-[var(--radius-lg)] border border-[var(--color-border)] object-cover"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={uploadImage}
                    disabled={isUploadingImage}
                    className="block w-full text-sm text-[var(--color-muted)] file:mr-3 file:rounded-[var(--radius-md)] file:border-0 file:bg-[var(--color-action-soft)] file:px-3.5 file:py-2 file:text-xs file:font-semibold file:text-[var(--color-action)]"
                  />
                  <p className="mt-1.5 text-xs text-[var(--color-muted)]">
                    JPEG, PNG, or WebP up to 10 MB.
                  </p>
                </div>
              </div>
              {isUploadingImage && (
                <p role="status" className="mt-2 text-sm text-[var(--color-muted)]">
                  Uploading image…
                </p>
              )}
              {imageError && (
                <p role="alert" className="mt-2 text-sm text-[var(--color-danger)]">
                  {imageError}
                </p>
              )}
            </div>

            <Input
              id="creator-display-name"
              label="Display name"
              value={values.creator_display_name || ''}
              onChange={(event) => update('creator_display_name', event.target.value)}
            />
            <Input
              id="creator-location"
              label="Location"
              value={values.location || ''}
              onChange={(event) => update('location', event.target.value)}
            />
            <Input
              id="creator-audience"
              label="Audience size"
              type="number"
              min="0"
              value={values.audience_size || ''}
              onChange={(event) => update('audience_size', Number(event.target.value))}
            />
            <Input
              id="creator-price"
              label="Starting price (USD)"
              type="number"
              min="0"
              step="0.01"
              value={values.starting_price || ''}
              onChange={(event) => update('starting_price', event.target.value)}
            />
            <Input
              id="creator-niche"
              label="Niche"
              value={values.niche || ''}
              onChange={(event) => update('niche', event.target.value)}
            />
            <Input
              id="creator-languages"
              label="Languages (comma separated)"
              value={(values.languages || []).join(', ')}
              onChange={(event) =>
                update(
                  'languages',
                  event.target.value
                    .split(',')
                    .map((item) => item.trim())
                    .filter(Boolean),
                )
              }
            />
            <label>
              <span className="mb-2 block text-sm font-semibold text-[var(--color-ink)]">
                Preferred interface language
              </span>
              <select
                value={values.preferred_language || 'en'}
                onChange={(event) => update('preferred_language', event.target.value)}
                className="h-11 w-full rounded-[var(--radius-md)] border border-[var(--color-border)] bg-white px-3.5 text-sm"
              >
                <option value="en">English</option>
                <option value="te">Telugu</option>
                <option value="hi">Hindi</option>
                <option value="ta">Tamil</option>
                <option value="kn">Kannada</option>
              </select>
            </label>
            <label>
              <span className="mb-2 block text-sm font-semibold text-[var(--color-ink)]">
                Profile visibility
              </span>
              <select
                value={values.visibility || 'PRIVATE'}
                onChange={(event) => update('visibility', event.target.value)}
                className="h-11 w-full rounded-[var(--radius-md)] border border-[var(--color-border)] bg-white px-3.5 text-sm"
              >
                <option value="PRIVATE">Private — approved connections only</option>
                <option value="PUBLIC">Public — anyone can view approved public information</option>
              </select>
            </label>
            <Input
              id="creator-skills"
              label="Skills (comma separated)"
              value={(values.skills || []).join(', ')}
              onChange={(event) =>
                update(
                  'skills',
                  event.target.value
                    .split(',')
                    .map((item) => item.trim())
                    .filter(Boolean),
                )
              }
              className="sm:col-span-2"
            />
            <label className="sm:col-span-2">
              <span className="mb-2 block text-sm font-semibold text-[var(--color-ink)]">Bio</span>
              <textarea
                rows={4}
                value={values.bio || ''}
                onChange={(event) => update('bio', event.target.value)}
                className="w-full rounded-[var(--radius-md)] border border-[var(--color-border)] px-3.5 py-3 text-sm focus:border-[var(--color-action)] focus:outline-none"
              />
            </label>
          </div>

          <fieldset>
            <legend className="text-sm font-semibold text-[var(--color-ink)]">Categories</legend>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {categoryOptions.map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={(values.categories || []).includes(option)}
                  onClick={() => toggleOption('categories', option)}
                  className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    (values.categories || []).includes(option)
                      ? 'border-[var(--color-accent)] bg-[var(--color-accent-soft)] text-[#197668]'
                      : 'border-[var(--color-border)] text-[var(--color-muted)] hover:bg-[var(--color-surface-subtle)]'
                  }`}
                >
                  {option}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="text-sm font-semibold text-[var(--color-ink)]">Platforms</legend>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {platformOptions.map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={(values.platforms || []).includes(option)}
                  onClick={() => toggleOption('platforms', option)}
                  className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    (values.platforms || []).includes(option)
                      ? 'border-[var(--color-accent)] bg-[var(--color-accent-soft)] text-[#197668]'
                      : 'border-[var(--color-border)] text-[var(--color-muted)] hover:bg-[var(--color-surface-subtle)]'
                  }`}
                >
                  {option}
                </button>
              ))}
            </div>
          </fieldset>

          <div className="flex flex-wrap justify-end gap-3 border-t border-[var(--color-border)] pt-4">
            <Button
              type="button"
              variant="secondary"
              disabled={isSaving}
              onClick={() => {
                setDraft(null)
                setError('')
                setIsEditing(false)
              }}
            >
              Cancel
            </Button>
            <Button type="submit" loading={isSaving}>
              {isSaving ? 'Saving…' : 'Save changes'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
