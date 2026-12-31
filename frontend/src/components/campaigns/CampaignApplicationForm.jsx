import { useState } from 'react'

import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { Input } from '../ui/Input'
import { CreatorLoadingPanel } from '../creator/CreatorLoadingPanel'
import { useCreatorResource } from '../../hooks/useCreatorResource'
import { creatorService } from '../../services/creatorService'
import { getApiErrorMessage } from '../../utils/authHelpers'

export function CampaignApplicationForm({ campaignId, onSubmitted }) {
  const portfolio = useCreatorResource(
    (signal) => creatorService.getPortfolio({ page: 1 }, { signal }),
    [],
  )
  const [proposalMessage, setProposalMessage] = useState('')
  const [proposedCompensation, setProposedCompensation] = useState('')
  const [portfolioItemIds, setPortfolioItemIds] = useState([])
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const items = creatorService
    .listData({ data: portfolio.data })
    .filter((item) => item.is_published && !item.is_private)

  const togglePortfolioItem = (id) => {
    setPortfolioItemIds((current) =>
      current.includes(id)
        ? current.filter((itemId) => itemId !== id)
        : [...current, id],
    )
  }

  const submit = async (event) => {
    event.preventDefault()
    if (isSubmitting) return
    if (!proposalMessage.trim()) {
      setError('Enter a proposal message.')
      return
    }
    if (
      proposedCompensation !== '' &&
      (!Number.isFinite(Number(proposedCompensation)) ||
        Number(proposedCompensation) < 0)
    ) {
      setError('Enter a valid non-negative proposed compensation amount.')
      return
    }

    setIsSubmitting(true)
    setError('')
    try {
      await creatorService.submitCampaignApplication(campaignId, {
        proposal_message: proposalMessage.trim(),
        proposed_compensation:
          proposedCompensation === '' ? null : proposedCompensation,
        portfolio_item_ids: portfolioItemIds,
      })
      setSubmitted(true)
      onSubmitted?.()
    } catch (requestError) {
      setError(
        getApiErrorMessage(
          requestError,
          'Your campaign application could not be submitted.',
        ),
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  if (submitted) {
    return (
      <Card className="border border-[var(--color-success-soft)] p-5">
        <p role="status" className="font-semibold text-[var(--color-success)]">
          Your application was submitted.
        </p>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          You can track its status from Applications in your creator workspace.
        </p>
      </Card>
    )
  }

  return (
    <Card className="p-5 sm:p-6">
      <h2 className="text-xl font-bold text-[var(--color-ink)]">Apply to this campaign</h2>
      <p className="mt-2 text-sm leading-6 text-[var(--color-muted)]">
        Your proposed compensation becomes the agreed collaboration amount if the
        organization accepts. The campaign budget is not your proposed compensation.
      </p>
      <form className="mt-5 space-y-4" onSubmit={submit}>
        {error && (
          <p role="alert" className="text-sm text-[var(--color-danger)]">
            {error}
          </p>
        )}
        <label className="block">
          <span className="mb-2 block text-sm font-semibold text-[var(--color-ink)]">
            Proposal
          </span>
          <textarea
            required
            maxLength={5000}
            rows={5}
            value={proposalMessage}
            onChange={(event) => setProposalMessage(event.target.value)}
            className="w-full rounded-[var(--radius-md)] border border-[var(--color-border)] px-3.5 py-3 text-sm focus:border-[var(--color-action)] focus:outline-none"
          />
        </label>
        <Input
          id="application-compensation"
          label="Proposed compensation (USD, optional)"
          type="number"
          min="0"
          step="0.01"
          value={proposedCompensation}
          onChange={(event) => setProposedCompensation(event.target.value)}
          hint="Leave blank if you do not want to propose an amount."
        />
        {portfolio.error ? (
          <div role="alert" className="text-sm text-[var(--color-danger)]">
            <p>Your public portfolio references could not be loaded.</p>
            <button type="button" className="mt-1 font-semibold underline" onClick={portfolio.reload}>
              Retry
            </button>
          </div>
        ) : portfolio.isLoading ? (
          <CreatorLoadingPanel rows={1} />
        ) : items.length > 0 ? (
          <fieldset>
            <legend className="text-sm font-semibold text-[var(--color-ink)]">
              Relevant public portfolio items (optional)
            </legend>
            <div className="mt-2 space-y-2">
              {items.map((item) => (
                <label key={item.id} className="flex items-start gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={portfolioItemIds.includes(item.id)}
                    onChange={() => togglePortfolioItem(item.id)}
                    className="mt-1"
                  />
                  <span>
                    <span className="font-semibold">{item.title}</span>
                    {item.category && (
                      <span className="text-[var(--color-muted)]"> · {item.category}</span>
                    )}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        ) : null}
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Submitting…' : 'Submit application'}
        </Button>
      </form>
    </Card>
  )
}
