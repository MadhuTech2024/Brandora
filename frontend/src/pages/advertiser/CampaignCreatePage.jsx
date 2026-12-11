import { AlertCircle, ArrowLeft, LoaderCircle } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'

import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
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
  deliverable_requirements: '',
  guidelines: '',
  status: 'DRAFT',
}

const platforms = ['Instagram', 'TikTok', 'YouTube', 'Facebook', 'LinkedIn']

export function CampaignCreatePage() {
  const navigate = useNavigate()
  const [values, setValues] = useState(initialValues)
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const update = (field, value) => {
    setValues((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: undefined }))
    setFormError('')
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
      })
      navigate(`/advertiser/campaigns/${campaign.id}`)
    } catch (error) {
      const normalized = normalizeApiErrors(error)
      setErrors(normalized.fields)
      setFormError(normalized.form)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="mx-auto max-w-4xl">
      <Link
        to="/advertiser/campaigns"
        className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--color-muted)] hover:text-[var(--color-ink)]"
      >
        <ArrowLeft size={16} /> Back to campaigns
      </Link>
      <div className="mt-5">
        <p className="text-sm font-semibold text-[var(--color-action)]">New campaign</p>
        <h2 className="mt-2 text-3xl font-bold text-[var(--color-ink)]">Create a campaign</h2>
        <p className="mt-2 text-sm text-[var(--color-muted)]">
          Define the brief, budget, timeline, and deliverables for your creator collaboration.
        </p>
      </div>

      <form onSubmit={handleSubmit} noValidate className="mt-7 space-y-6">
        {formError && (
          <div role="alert" className="flex gap-3 rounded-[var(--radius-md)] bg-[var(--color-danger-soft)] p-4 text-sm text-[var(--color-danger)]">
            <AlertCircle size={18} /> {formError}
          </div>
        )}
        <Card className="p-5 sm:p-6">
          <h3 className="font-bold text-[var(--color-ink)]">Campaign overview</h3>
          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <Input
              id="campaign-title"
              label="Campaign title"
              value={values.title}
              onChange={(event) => update('title', event.target.value)}
              error={errors.title}
              className="sm:col-span-2"
            />
            <label className="sm:col-span-2">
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
            <Input
              id="campaign-audience"
              label="Target audience"
              value={values.target_audience}
              onChange={(event) => update('target_audience', event.target.value)}
              error={errors.target_audience}
              className="sm:col-span-2"
            />
          </div>
        </Card>

        <Card className="p-5 sm:p-6">
          <h3 className="font-bold text-[var(--color-ink)]">Budget and timeline</h3>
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
          </div>
          <fieldset className="mt-5">
            <legend className="mb-2 text-sm font-semibold text-[var(--color-ink)]">
              Platforms
            </legend>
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
                    className={`rounded-full border px-3 py-1.5 text-sm font-semibold ${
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
            {errors.platforms && (
              <p className="mt-2 text-xs text-[var(--color-danger)]">{errors.platforms}</p>
            )}
          </fieldset>
        </Card>

        <Card className="p-5 sm:p-6">
          <h3 className="font-bold text-[var(--color-ink)]">Requirements</h3>
          <div className="mt-5 space-y-5">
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
