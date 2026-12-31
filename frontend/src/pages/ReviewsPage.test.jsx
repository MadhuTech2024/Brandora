import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

import { ReviewsPage } from './ReviewsPage'

const mocks = vi.hoisted(() => ({
  getEligibility: vi.fn(),
  getSubmitted: vi.fn(),
  getReceived: vi.fn(),
  submit: vi.fn(),
  user: { id: 3, role: 'CREATOR' },
}))

vi.mock('../services/reviewService', () => ({
  reviewService: {
    getEligibility: mocks.getEligibility,
    getSubmitted: mocks.getSubmitted,
    getReceived: mocks.getReceived,
    submit: mocks.submit,
  },
}))

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({ user: mocks.user }),
}))

function renderPage(path = '/creator/reviews') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/creator/reviews" element={<ReviewsPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('ReviewsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.user = { id: 3, role: 'CREATOR' }
    mocks.getEligibility.mockResolvedValue({
      count: 1,
      results: [
        {
          collaboration: 12,
          campaign_title: 'Test Campaign',
          other_party_name: 'Test Organization',
        },
      ],
    })
    mocks.getSubmitted.mockResolvedValue({ count: 0, results: [] })
    mocks.getReceived.mockResolvedValue({ count: 0, results: [] })
  })

  it('shows eligible collaborations and submits a validated review', async () => {
    const user = userEvent.setup()
    mocks.submit.mockResolvedValue({ visibility: 'pending', review: { id: 9 } })
    renderPage()

    expect(await screen.findByText('Test Campaign')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Write review' }))
    expect(screen.getByLabelText('Communication')).toHaveValue('')
    await user.clear(screen.getByLabelText('Written feedback (optional)'))
    await user.type(screen.getByLabelText('Written feedback (optional)'), 'Professional team.')
    await user.click(screen.getByRole('button', { name: 'Submit review' }))

    await waitFor(() => {
      expect(mocks.submit).toHaveBeenCalledWith(expect.objectContaining({
        collaboration: 12,
        rating: 5,
        feedback: 'Professional team.',
        dimensions: {},
      }))
    })
  })

  it('renders empty states when no reviews are available', async () => {
    mocks.getEligibility.mockResolvedValue({ count: 0, results: [] })
    renderPage()
    expect(await screen.findByText('No completed collaborations need a review.')).toBeInTheDocument()
    expect(screen.getByText('No submitted reviews.')).toBeInTheDocument()
  })

  it('opens the requested eligible collaboration from a collaboration link', async () => {
    renderPage('/creator/reviews?collaboration=12')
    expect(await screen.findByRole('heading', { name: 'Review Test Organization' })).toBeInTheDocument()
  })

  it('uses organization-to-creator review criteria for organization accounts', async () => {
    const user = userEvent.setup()
    mocks.user = { id: 4, role: 'ADVERTISER' }
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Write review' }))
    expect(screen.getByLabelText('Content quality')).toBeInTheDocument()
    expect(screen.getByLabelText('Reliability and timeliness')).toBeInTheDocument()
    expect(screen.queryByLabelText('Payment experience')).not.toBeInTheDocument()
  })

  it('prevents duplicate submissions while a request is pending', async () => {
    const user = userEvent.setup()
    let resolveSubmit
    mocks.submit.mockReturnValue(new Promise((resolve) => {
      resolveSubmit = resolve
    }))
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Write review' }))
    const submitButton = screen.getByRole('button', { name: 'Submit review' })
    await user.click(submitButton)
    await user.click(submitButton)
    expect(mocks.submit).toHaveBeenCalledTimes(1)
    resolveSubmit({ visibility: 'pending', review: { id: 9 } })
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Review submitted.'))
  })

  it('shows submission errors without closing the review form', async () => {
    const user = userEvent.setup()
    mocks.submit.mockRejectedValue(new Error('Request failed'))
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Write review' }))
    await user.click(screen.getByRole('button', { name: 'Submit review' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('We could not reach the server.')
    expect(screen.getByRole('button', { name: 'Submit review' })).toBeInTheDocument()
  })
})
