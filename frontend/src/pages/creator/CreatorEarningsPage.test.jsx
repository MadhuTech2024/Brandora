import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { CreatorEarningsPage } from './CreatorEarningsPage'

const mocks = vi.hoisted(() => ({
  getSummary: vi.fn(),
  getEarnings: vi.fn(),
  getPayouts: vi.fn(),
  requestPayout: vi.fn(),
}))

vi.mock('../../services/paymentService', () => ({
  paymentService: {
    getEarningsSummary: mocks.getSummary,
    getEarnings: mocks.getEarnings,
    getPayouts: mocks.getPayouts,
    requestPayout: mocks.requestPayout,
  },
}))

describe('CreatorEarningsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.getSummary.mockResolvedValue({
      total_confirmed: { USD: '250.00' },
      available_balance: { USD: '150.00' },
      pending_earnings: { USD: '100.00' },
      completed_payouts: { USD: '50.00' },
    })
    mocks.getEarnings.mockResolvedValue({ results: [] })
    mocks.getPayouts.mockResolvedValue({ results: [] })
  })

  it('renders financial empty states and summary values', async () => {
    render(<CreatorEarningsPage />)
    expect(await screen.findByText('USD 250.00')).toBeInTheDocument()
    expect(screen.getByText('No confirmed or pending earnings.')).toBeInTheDocument()
    expect(screen.getByText('No payout requests.')).toBeInTheDocument()
  })

  it('validates payout amount and submits a valid request', async () => {
    const user = userEvent.setup()
    mocks.requestPayout.mockResolvedValue({ id: 9, status: 'REQUESTED' })
    render(<CreatorEarningsPage />)
    await screen.findByText('USD 250.00')

    await user.click(screen.getByRole('button', { name: 'Request payout' }))
    expect(await screen.findByText('Enter a positive payout amount.')).toBeInTheDocument()

    await user.type(screen.getByLabelText('Amount'), '50')
    await user.click(screen.getByRole('button', { name: 'Request payout' }))
    await waitFor(() => {
      expect(mocks.requestPayout).toHaveBeenCalledWith(expect.objectContaining({
        amount: '50',
        currency: 'USD',
      }))
    })
  })
})
