import { beforeEach, describe, expect, it, vi } from 'vitest'

import { paymentService } from './paymentService'

const api = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
}))

vi.mock('./api', () => ({ default: api }))

describe('paymentService', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('fetches creator earnings and payout history', async () => {
    api.get
      .mockResolvedValueOnce({ data: { available_balance: '250.00' } })
      .mockResolvedValueOnce({ data: { results: [] } })
      .mockResolvedValueOnce({ data: { results: [] } })

    await expect(paymentService.getEarningsSummary()).resolves.toEqual({
      available_balance: '250.00',
    })
    await expect(paymentService.getEarnings()).resolves.toEqual({ results: [] })
    await expect(paymentService.getPayouts()).resolves.toEqual({ results: [] })

    expect(api.get).toHaveBeenNthCalledWith(1, '/payments/earnings/summary/', {})
  })

  it('initiates and requests payout/refund foundation calls', async () => {
    api.post
      .mockResolvedValueOnce({ data: { id: 1, status: 'PENDING' } })
      .mockResolvedValueOnce({ data: { id: 2, status: 'REQUESTED' } })
      .mockResolvedValueOnce({ data: { id: 3, status: 'REQUESTED' } })

    await paymentService.initiatePayment({ collaboration: 12, idempotency_key: 'pay-1' })
    await paymentService.requestPayout({ amount: '10.00', idempotency_key: 'payout-1' })
    await paymentService.requestRefund({ transaction: 1, amount: '5.00', idempotency_key: 'refund-1' })

    expect(api.post).toHaveBeenNthCalledWith(
      1,
      '/payments/organization/initiate/',
      { collaboration: 12, idempotency_key: 'pay-1' },
    )
  })
})
