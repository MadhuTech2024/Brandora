import { Building2, Edit3, Globe, Mail, MapPin, ShieldCheck } from 'lucide-react'
import { useState } from 'react'

import { ErrorPanel } from '../../components/advertiser/ErrorPanel'
import { LoadingPanel } from '../../components/advertiser/LoadingPanel'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import { Modal } from '../../components/ui/Modal'
import { PageHeader } from '../../components/ui/PageHeader'
import { useAdvertiserResource } from '../../hooks/useAdvertiserResource'
import { useLocale } from '../../i18n/useLocale'
import { advertiserService } from '../../services/advertiserService'
import { getApiErrorMessage } from '../../utils/authHelpers'

export function AdvertiserProfilePage() {
  const { setLanguage } = useLocale()
  const resource = useAdvertiserResource(
    (signal) => advertiserService.getAdvertiserProfile({ signal }),
    [],
  )
  const [draft, setDraft] = useState(null)
  const [isEditing, setIsEditing] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')
  const [logoPreview, setLogoPreview] = useState('')
  const [logoError, setLogoError] = useState('')
  const [isUploadingLogo, setIsUploadingLogo] = useState(false)

  const values = draft || resource.data || {}
  const update = (field, value) => {
    setDraft({ ...values, [field]: value })
    setSaved(false)
  }

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    setIsSaving(true)
    try {
      const updated = await advertiserService.updateAdvertiserProfile(values)
      resource.setData(updated)
      setDraft(null)
      if (updated.preferred_language) await setLanguage(updated.preferred_language)
      setSaved(true)
      setIsEditing(false)
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'The profile could not be saved.'))
    } finally {
      setIsSaving(false)
    }
  }

  const uploadLogo = async (event) => {
    const file = event.target.files?.[0]
    if (!file) return
    setLogoError('')
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setLogoError('Choose a JPEG, PNG, or WebP image.')
      return
    }
    if (file.size > 10 * 1024 * 1024) {
      setLogoError('The logo must be no more than 10 MB.')
      return
    }
    setLogoPreview(URL.createObjectURL(file))
    setIsUploadingLogo(true)
    try {
      const updated = await advertiserService.uploadAdvertiserLogo(file)
      setDraft(updated)
      resource.setData(updated)
      setLogoPreview(updated.logo_file_url || '')
    } catch (requestError) {
      setLogoPreview('')
      setLogoError(getApiErrorMessage(requestError, 'The logo could not be uploaded.'))
    } finally {
      setIsUploadingLogo(false)
    }
  }

  if (resource.error) return <ErrorPanel message={resource.error} onRetry={resource.reload} />
  if (resource.isLoading) return <LoadingPanel rows={4} />

  const profile = resource.data || {}
  const logoSrc = profile.logo_file_url || profile.logo_url

  return (
    <div className="mx-auto max-w-5xl space-y-7">
      <PageHeader
        eyebrow="Business identity"
        title="Business profile"
        description="Manage the organization details and brand logo shown on your campaigns."
        actions={
          <Button
            type="button"
            onClick={() => {
              setDraft({ ...profile })
              setError('')
              setLogoError('')
              setSaved(false)
              setIsEditing(true)
            }}
          >
            <Edit3 size={16} /> Edit business profile
          </Button>
        }
      />

      {saved && (
        <p
          role="status"
          className="rounded-[var(--radius-md)] border border-[var(--color-success)]/20 bg-[var(--color-success-soft)] px-4 py-3 text-sm font-semibold text-[var(--color-success)]"
        >
          Profile saved.
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
        <Card className="p-6 text-center">
          {logoSrc ? (
            <img
              src={logoSrc}
              alt={`${profile.business_name || 'Organization'} logo`}
              className="mx-auto h-36 w-36 rounded-[var(--radius-xl)] border border-[var(--color-border)] object-cover shadow-xs"
            />
          ) : (
            <div className="mx-auto grid h-36 w-36 place-items-center rounded-[var(--radius-xl)] bg-[var(--color-action-soft)] text-[var(--color-action)]">
              <Building2 size={44} />
            </div>
          )}
          <h3 className="mt-4 text-xl font-bold text-[var(--color-ink)]">
            {profile.business_name || 'Organization'}
          </h3>
          <p className="mt-1 inline-flex items-center gap-1.5 text-sm text-[var(--color-muted)]">
            <MapPin size={14} /> {profile.location || 'Location not provided'}
          </p>
          <div className="mt-4 flex justify-center">
            <Badge variant={profile.visibility === 'PUBLIC' ? 'action' : 'neutral'}>
              <ShieldCheck size={12} className="mr-1" />
              {profile.visibility || 'PRIVATE'} profile
            </Badge>
          </div>
          {profile.industry && (
            <p className="mt-3 text-xs font-semibold text-[var(--color-action)]">{profile.industry}</p>
          )}
        </Card>

        <Card className="p-6">
          <h3 className="font-bold text-[var(--color-ink)]">Organization overview</h3>
          <p className="mt-2.5 text-sm leading-7 text-[var(--color-muted)]">
            {profile.description || 'No organization description added yet.'}
          </p>

          <dl className="mt-6 grid gap-5 border-t border-[var(--color-border)] pt-5 sm:grid-cols-2">
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                Contact person
              </dt>
              <dd className="mt-1.5 text-sm font-semibold text-[var(--color-ink)]">
                {profile.contact_name || 'Not provided'}
              </dd>
            </div>
            <div>
              <dt className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                <Mail size={13} /> Business email
              </dt>
              <dd className="mt-1.5 text-sm text-[var(--color-ink)]">
                {profile.business_email || 'Not provided'}
              </dd>
            </div>
            <div>
              <dt className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                <Globe size={13} /> Website
              </dt>
              <dd className="mt-1.5 text-sm text-[var(--color-ink)]">
                {profile.website || 'Not provided'}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                Categories
              </dt>
              <dd className="mt-2 flex flex-wrap gap-1.5">
                {profile.categories?.length ? (
                  profile.categories.map((cat) => (
                    <Badge key={cat} variant="action">
                      {cat}
                    </Badge>
                  ))
                ) : (
                  <span className="text-sm text-[var(--color-muted)]">Not provided</span>
                )}
              </dd>
            </div>
          </dl>
        </Card>
      </div>

      <Modal
        open={isEditing}
        onClose={() => {
          if (isSaving) return
          setDraft(null)
          setError('')
          setIsEditing(false)
        }}
        title="Edit business profile"
        description="Update your organization details, visibility, and brand logo."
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
                Brand logo
              </span>
              <div className="flex flex-wrap items-center gap-4">
                {(logoPreview || values.logo_file_url || values.logo_url) && (
                  <img
                    src={logoPreview || values.logo_file_url || values.logo_url}
                    alt="Brand logo preview"
                    className="h-24 w-24 rounded-[var(--radius-md)] border border-[var(--color-border)] object-cover"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={uploadLogo}
                    disabled={isUploadingLogo}
                    className="block w-full text-sm text-[var(--color-muted)] file:mr-3 file:rounded-[var(--radius-md)] file:border-0 file:bg-[var(--color-action-soft)] file:px-3.5 file:py-2 file:text-xs file:font-semibold file:text-[var(--color-action)]"
                  />
                  <p className="mt-1.5 text-xs text-[var(--color-muted)]">
                    JPEG, PNG, or WebP up to 10 MB.
                  </p>
                </div>
              </div>
              {isUploadingLogo && (
                <p role="status" className="mt-2 text-sm text-[var(--color-muted)]">
                  Uploading logo…
                </p>
              )}
              {logoError && (
                <p role="alert" className="mt-2 text-sm text-[var(--color-danger)]">
                  {logoError}
                </p>
              )}
            </div>
            {[
              ['business_name', 'Business name'],
              ['contact_name', 'Contact person'],
              ['business_email', 'Business email'],
              ['website', 'Website'],
              ['industry', 'Industry'],
              ['location', 'Location'],
              ['logo_url', 'Logo URL'],
            ].map(([field, label]) => (
              <Input
                key={field}
                id={`profile-${field}`}
                label={label}
                type={field === 'business_email' ? 'email' : 'text'}
                value={values[field] || ''}
                onChange={(event) => update(field, event.target.value)}
              />
            ))}
            <Input
              id="profile-categories"
              label="Categories (comma separated)"
              value={(values.categories || []).join(', ')}
              onChange={(event) =>
                update(
                  'categories',
                  event.target.value
                    .split(',')
                    .map((item) => item.trim())
                    .filter(Boolean),
                )
              }
              className="sm:col-span-2"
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
                Organization profile visibility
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
            <label className="sm:col-span-2">
              <span className="mb-2 block text-sm font-semibold text-[var(--color-ink)]">
                Description
              </span>
              <textarea
                rows={4}
                value={values.description || ''}
                onChange={(event) => update('description', event.target.value)}
                className="w-full rounded-[var(--radius-md)] border border-[var(--color-border)] px-3.5 py-3 text-sm focus:border-[var(--color-action)] focus:outline-none"
              />
            </label>
          </div>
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
              Save profile
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
