import { CircleDollarSign } from 'lucide-react'
import { useEffect, useState } from 'react'

import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { paymentService } from '../../services/paymentService'
import { getApiErrorMessage } from '../../utils/authHelpers'

export function AdvertiserPaymentsPage() {
  const [payments, setPayments] = useState([])
  const [refunds, setRefunds] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [initiating, setInitiating] = useState(null)

  useEffect(() => {
    let active = true
    Promise.all([
      paymentService.getOrganizationPayments(),
      paymentService.getRefunds(),
    ])
      .then(([paymentData, refundData]) => {
        if (!active) return
        setPayments(paymentData.results || [])
        setRefunds(refundData.results || [])
      })
      .catch((requestError) => {
        if (active) setError(getApiErrorMessage(requestError, 'Payment history could not be loaded.'))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const initiate = async (collaboration) => {
    setInitiating(collaboration)
    setError('')
    try {
      const payment = await paymentService.initiatePayment({
        collaboration,
        idempotency_key: `org-payment-${crypto.randomUUID?.() || `${collaboration}-${Date.now()}`}`,
      })
      setPayments((current) => [payment, ...current.filter((item) => item.id !== payment.id)])
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Payment initiation could not be completed.'))
    } finally {
      setInitiating(null)
    }
  }

  return (
    <div className="mx-auto max-w-6xl">
      <p className="text-sm font-semibold text-[var(--color-action)]">Financial management</p>
      <h2 className="mt-2 text-3xl font-bold text-[var(--color-ink)]">Payments</h2>
      <p className="mt-2 text-sm text-[var(--color-muted)]">
        Test-provider payment records and refunds. Real money processing is not activated.
      </p>
      {error && <p role="alert" className="mt-5 text-sm text-[var(--color-danger)]">{error}</p>}
      {loading ? (
        <Card className="mt-7 p-6 text-sm text-[var(--color-muted)]">Loading payment history…</Card>
      ) : (
        <>
          <Card className="mt-7 p-5">
            <h3 className="font-bold text-[var(--color-ink)]">Payment history</h3>
            {payments.length ? payments.map((item) => (
              <div key={item.id} className="mt-4 flex flex-col gap-3 border-t border-[var(--color-border)] pt-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-semibold text-[var(--color-ink)]">
                    {item.creator_name ? `${item.creator_name} · ` : ''}${item.gross_amount} {item.currency}
                  </p>
                  <p className="mt-1 text-xs text-[var(--color-muted)]">Collaboration {item.collaboration} · {item.status}</p>
                </div>
                {item.provider_reference && <span className="text-xs text-[var(--color-muted)]">{item.provider_reference}</span>}
              </div>
            )) : (
              <p className="mt-3 text-sm text-[var(--color-muted)]">No payment records.</p>
            )}
          </Card>
          <Card className="mt-7 p-5">
            <h3 className="font-bold text-[var(--color-ink)]">Initiate test payment</h3>
            <p className="mt-2 text-sm text-[var(--color-muted)]">
              Enter a collaboration with an active agreement. The test provider will not charge real money.
            </p>
            <div className="mt-4 flex gap-3">
              <label className="text-sm">
                <span className="mb-2 block font-semibold">Collaboration ID</span>
                <input
                  id="payment-collaboration"
                  type="number"
                  min="1"
                  className="h-11 rounded-[var(--radius-md)] border border-[var(--color-border)] px-3"
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault()
                      initiate(Number(event.currentTarget.value))
                    }
                  }}
                />
              </label>
              <Button
                type="button"
                className="mt-[28px]"
                onClick={() => {
                  const input = document.getElementById('payment-collaboration')
                  if (input?.value) initiate(Number(input.value))
                }}
              >
                <CircleDollarSign size={17} />
                {initiating ? 'Initiating…' : 'Initiate test payment'}
              </Button>
            </div>
          </Card>
          <Card className="mt-7 p-5">
            <h3 className="font-bold text-[var(--color-ink)]">Refund history</h3>
            {refunds.length ? refunds.map((item) => (
              <div key={item.id} className="mt-4 border-t border-[var(--color-border)] pt-4">
                <p className="text-sm font-semibold">${item.amount} · {item.status}</p>
                <p className="mt-1 text-xs text-[var(--color-muted)]">Transaction {item.transaction}</p>
              </div>
            )) : <p className="mt-3 text-sm text-[var(--color-muted)]">No refund requests.</p>}
          </Card>
        </>
      )}
    </div>
  )
}
