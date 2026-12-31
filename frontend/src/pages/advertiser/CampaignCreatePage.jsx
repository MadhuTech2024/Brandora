import { AlertCircle, ArrowLeft, LoaderCircle } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'

import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import { PageHeader } from '../../components/ui/PageHeader'
import { Select } from '../../components/ui/Select'
import { VoiceCampaignAssistant } from '../../components/voice/VoiceCampaignAssistant'
import { advertiserService } from '../../services/advertiserService'
import { normalizeApiErrors } from '../../utils/authHelpers'

const initialValues = {
  title: '',
  description: '',
  objective: '',
  category: '',
  target_audience: '',
  platforms: [],
  budget: '',
  start_date: '',
  end_date: '',
  max_creators: '',
  deliverable_requirements: '',
  guidelines: '',
  status: 'DRAFT',
}

const platforms = ['Instagram', 'TikTok', 'YouTube', 'Facebook', 'LinkedIn']

function SectionHeading({ step, title, subtitle }) {
  return (
    <div className="flex items-start gap-3">
      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[var(--color-action-soft)] text-xs font-extrabold text-[var(--color-action)]">
        {step}
      </span>
      <div>
        <h3 className="font-bold text-[var(--color-ink)]">{title}</h3>
        {subtitle && <p className="mt-0.5 text-xs text-[var(--color-muted)]">{subtitle}</p>}
      </div>
    </div>
  )
}

export function CampaignCreatePage() {
  const navigate = useNavigate()
  const [values, setValues] = useState(initialValues)
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [productImages, setProductImages] = useState([])
  const [imageError, setImageError] = useState('')

  const update = (field, value) => {
    setValues((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: undefined }))
    setFormError('')
  }

  const selectProductImages = (event) => {
    setImageError('')
    const files = Array.from(event.target.files || [])
    const invalidType = files.find(
      (file) => !['image/jpeg', 'image/png', 'image/webp'].includes(file.type),
    )
    const invalidSize = files.find((file) => file.size > 10 * 1024 * 1024)
    if (invalidType) {
      setImageError('Only JPEG, PNG, and WebP product images are supported.')
      return
    }
    if (invalidSize) {
      setImageError('Each product image must be no more than 10 MB.')
      return
    }
    setProductImages(files.slice(0, 8))
  }

  const validate = () => {
    const nextErrors = {}
    if (!values.title.trim()) nextErrors.title = 'Enter a campaign title.'
    if (!values.description.trim()) nextErrors.description = 'Add a campaign description.'
    if (!values.objective.trim()) nextErrors.objective = 'Enter the campaign objective.'
    if (!values.category.trim()) nextErrors.category = 'Choose a category.'
    if (!values.target_audience.trim()) nextErrors.target_audience = 'Describe the target audience.'
    if (!values.platforms.length) nextErrors.platforms = 'Select at least one platform.'
    if (!values.budget || Number(values.budget) <= 0) {
      nextErrors.budget = 'Enter a budget greater than zero.'
    }
    if (!values.start_date) nextErrors.start_date = 'Choose a start date.'
    if (!values.end_date) nextErrors.end_date = 'Choose an end date.'
    if (values.start_date && values.end_date && values.end_date < values.start_date) {
      nextErrors.end_date = 'End date must be on or after the start date.'
    }
    if (
      values.max_creators &&
      (!Number.isInteger(Number(values.max_creators)) || Number(values.max_creators) < 1)
    ) {
      nextErrors.max_creators = 'Enter a whole number of at least one, or leave it blank.'
    }
    setErrors(nextErrors)
    return Object.keys(nextErrors).length === 0
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (!validate()) return
    setIsSubmitting(true)
    setFormError('')
    try {
      const campaign = await advertiserService.createCampaign({
        ...values,
        budget: Number(values.budget),
        max_creators: values.max_creators ? Number(values.max_creators) : null,
      })
      for (const file of productImages) {
        await advertiserService.uploadCampaignImage(campaign.id, file)
      }
      navigate(`/advertiser/campaigns/${campaign.id}`)
    } catch (error) {
      const normalized = normalizeApiErrors(error)
      setErrors(normalized.fields)
      setFormError(
        normalized.form || Object.values(normalized.fields).flat().join(' '),
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Link
        to="/advertiser/campaigns"
        className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--color-muted)] hover:text-[var(--color-ink)]"
      >
        <ArrowLeft size={16} /> Back to campaigns
      </Link>

      <PageHeader
        eyebrow="New campaign"
        title="Create a campaign"
        description="Define the brief, budget, timeline, and deliverables for your creator collaboration."
      />

      <form onSubmit={handleSubmit} noValidate className="space-y-6">
        {formError && (
          <div
            role="alert"
            className="flex gap-3 rounded-[var(--radius-md)] bg-[var(--color-danger-soft)] p-4 text-sm text-[var(--color-danger)]"
          >
            <AlertCircle size={18} /> {formError}
          </div>
        )}

        <VoiceCampaignAssistant values={values} onUpdate={update} />

        <Card className="p-5 sm:p-6">
          <SectionHeading
            step={1}
            title="Campaign overview"
            subtitle="Give creators a clear title and summary of your campaign."
          />
          <div className="mt-5 grid gap-5">
            <Input
              id="campaign-title"
              label="Campaign title"
              value={values.title}
              onChange={(event) => update('title', event.target.value)}
              error={errors.title}
            />
            <label>
              <span className="mb-2 block text-sm font-semibold text-[var(--color-ink)]">
                Description
              </span>
              <textarea
                rows={4}
                value={values.description}
                onChange={(event) => update('description', event.target.value)}
                aria-invalid={Boolean(errors.description)}
                className="w-full rounded-[var(--radius-md)] border border-[var(--color-border)] px-3.5 py-3 text-sm focus:border-[var(--color-action)] focus:outline-none"
              />
              {errors.description && (
                <span className="mt-1 block text-xs text-[var(--color-danger)]">
                  {errors.description}
                </span>
              )}
            </label>
          </div>
        </Card>

        <Card className="p-5 sm:p-6">
          <SectionHeading
            step={2}
            title="Product and brand details"
            subtitle="Specify your campaign goal and product category."
          />
          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <Input
              id="campaign-objective"
              label="Objective"
              value={values.objective}
              onChange={(event) => update('objective', event.target.value)}
              error={errors.objective}
            />
            <Input
              id="campaign-category"
              label="Category"
              value={values.category}
              onChange={(event) => update('category', event.target.value)}
              error={errors.category}
            />
          </div>
        </Card>

        <Card className="p-5 sm:p-6">
          <SectionHeading
            step={3}
            title="Target audience"
            subtitle="Describe the audience you want creators to reach."
          />
          <div className="mt-5">
            <Input
              id="campaign-audience"
              label="Target audience"
              value={values.target_audience}
              onChange={(event) => update('target_audience', event.target.value)}
              error={errors.target_audience}
            />
          </div>
        </Card>

        <Card className="p-5 sm:p-6">
          <SectionHeading
            step={4}
            title="Budget and timeline"
            subtitle="Set your budget, schedule, capacity, and draft or publish status."
          />
          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <Input
              id="campaign-budget"
              label="Campaign budget (USD)"
              type="number"
              min="0"
              step="0.01"
              value={values.budget}
              onChange={(event) => update('budget', event.target.value)}
              error={errors.budget}
            />
            <Select
              id="campaign-status"
              label="Status"
              value={values.status}
              onChange={(event) => update('status', event.target.value)}
            >
              <option value="DRAFT">Draft</option>
              <option value="PUBLISHED">Published</option>
            </Select>
            <Input
              id="campaign-start"
              label="Start date"
              type="date"
              value={values.start_date}
              onChange={(event) => update('start_date', event.target.value)}
              error={errors.start_date}
            />
            <Input
              id="campaign-end"
              label="End date"
              type="date"
              value={values.end_date}
              onChange={(event) => update('end_date', event.target.value)}
              error={errors.end_date}
            />
            <Input
              id="campaign-max-creators"
              label="Maximum creators (optional)"
              type="number"
              min="1"
              step="1"
              value={values.max_creators}
              onChange={(event) => update('max_creators', event.target.value)}
              error={errors.max_creators}
              hint="Leave blank for unlimited capacity. Pending direct invitations reserve a slot."
            />
          </div>
        </Card>

        <Card className="p-5 sm:p-6">
          <SectionHeading
            step={5}
            title="Platforms"
            subtitle="Choose the channels where content should be published."
          />
          <fieldset className="mt-4">
            <legend className="sr-only">Platforms</legend>
            <div className="flex flex-wrap gap-2">
              {platforms.map((platform) => {
                const selected = values.platforms.includes(platform)
                return (
                  <button
                    key={platform}
                    type="button"
                    aria-pressed={selected}
                    onClick={() =>
                      update(
                        'platforms',
                        selected
                          ? values.platforms.filter((item) => item !== platform)
                          : [...values.platforms, platform],
                      )
                    }
                    className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors ${
                      selected
                        ? 'border-[var(--color-action)] bg-[var(--color-action-soft)] text-[var(--color-action-dark)]'
                        : 'border-[var(--color-border)] text-[var(--color-muted)] hover:bg-[var(--color-surface-subtle)]'
                    }`}
                  >
                    {platform}
                  </button>
                )
              })}
            </div>
            {errors.platforms && (
              <p className="mt-2 text-xs text-[var(--color-danger)]">{errors.platforms}</p>
            )}
          </fieldset>
        </Card>

        <Card className="p-5 sm:p-6">
          <SectionHeading
            step={6}
            title="Deliverables"
            subtitle="Outline the expected posts, videos, or creative assets."
          />
          <div className="mt-4">
            <label>
              <span className="mb-2 block text-sm font-semibold text-[var(--color-ink)]">
                Deliverable requirements
              </span>
              <textarea
                rows={4}
                value={values.deliverable_requirements}
                onChange={(event) => update('deliverable_requirements', event.target.value)}
                className="w-full rounded-[var(--radius-md)] border border-[var(--color-border)] px-3.5 py-3 text-sm focus:border-[var(--color-action)] focus:outline-none"
              />
            </label>
          </div>
        </Card>

        <Card className="p-5 sm:p-6">
          <SectionHeading
            step={7}
            title="Guidelines"
            subtitle="Share brand voice, dos and don'ts, or approval notes."
          />
          <div className="mt-4">
            <label>
              <span className="mb-2 block text-sm font-semibold text-[var(--color-ink)]">
                Campaign guidelines
              </span>
              <textarea
                rows={4}
                value={values.guidelines}
                onChange={(event) => update('guidelines', event.target.value)}
                className="w-full rounded-[var(--radius-md)] border border-[var(--color-border)] px-3.5 py-3 text-sm focus:border-[var(--color-action)] focus:outline-none"
              />
            </label>
          </div>
        </Card>

        <Card className="p-5 sm:p-6">
          <SectionHeading
            step={8}
            title="Product images"
            subtitle="Optional. Add up to 8 JPEG, PNG, or WebP images."
          />
          <input
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp"
            onChange={selectProductImages}
            className="mt-4 block w-full text-sm text-[var(--color-muted)] file:mr-3 file:rounded-[var(--radius-md)] file:border-0 file:bg-[var(--color-action-soft)] file:px-3.5 file:py-2 file:text-xs file:font-semibold file:text-[var(--color-action)]"
          />
          {imageError && (
            <p role="alert" className="mt-2 text-sm text-[var(--color-danger)]">
              {imageError}
            </p>
          )}
          {productImages.length > 0 && (
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {productImages.map((file) => (
                <div key={`${file.name}-${file.size}`} className="relative">
                  <img
                    src={URL.createObjectURL(file)}
                    alt={file.name}
                    className="aspect-square w-full rounded-[var(--radius-md)] border border-[var(--color-border)] object-cover"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setProductImages((current) => current.filter((item) => item !== file))
                    }
                    className="absolute right-2 top-2 rounded-[var(--radius-sm)] bg-white px-2 py-1 text-xs font-semibold text-[var(--color-danger)] shadow"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}
        </Card>

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button as={Link} to="/advertiser/campaigns" variant="secondary">
            Cancel
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting && <LoaderCircle size={17} className="animate-spin" />}
            {isSubmitting ? 'Creating…' : 'Create campaign'}
          </Button>
        </div>
      </form>
    </div>
  )
}
