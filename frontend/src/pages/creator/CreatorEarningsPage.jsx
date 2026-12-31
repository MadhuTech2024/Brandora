import { CircleDollarSign, WalletCards } from 'lucide-react'
import { useEffect, useState } from 'react'

import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { paymentService } from '../../services/paymentService'
import { getApiErrorMessage } from '../../utils/authHelpers'

function CurrencyAmounts({ amounts }) {
  const entries = Object.entries(amounts || {})
  if (!entries.length) return <span>No amounts</span>
  return (
    <span className="block">
      {entries.map(([currency, amount]) => (
        <span key={currency} className="block">
          {currency} {amount}
        </span>
      ))}
    </span>
  )
}

export function CreatorEarningsPage() {
  const [summary, setSummary] = useState(null)
  const [earnings, setEarnings] = useState([])
  const [payouts, setPayouts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [payoutAmount, setPayoutAmount] = useState('')
  const [payoutError, setPayoutError] = useState('')
  const [payoutSuccess, setPayoutSuccess] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [payoutCurrency, setPayoutCurrency] = useState('USD')

  useEffect(() => {
    let active = true
    Promise.all([
      paymentService.getEarningsSummary(),
      paymentService.getEarnings(),
      paymentService.getPayouts(),
    ])
      .then(([summaryData, earningsData, payoutData]) => {
        if (!active) return
        setSummary(summaryData)
        setEarnings(earningsData.results || [])
        setPayouts(payoutData.results || [])
      })
      .catch((requestError) => {
        if (active) setError(getApiErrorMessage(requestError, 'Financial information could not be loaded.'))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const reload = async () => {
    const [summaryData, earningsData, payoutData] = await Promise.all([
      paymentService.getEarningsSummary(),
      paymentService.getEarnings(),
      paymentService.getPayouts(),
    ])
    setSummary(summaryData)
    setEarnings(earningsData.results || [])
    setPayouts(payoutData.results || [])
  }

  const requestPayout = async (event) => {
    event.preventDefault()
    setPayoutError('')
    setPayoutSuccess('')
    const amount = Number(payoutAmount)
    if (!payoutAmount || !Number.isFinite(amount) || amount <= 0) {
      setPayoutError('Enter a positive payout amount.')
      return
    }
    setSubmitting(true)
    try {
      await paymentService.requestPayout({
        amount: payoutAmount,
        currency: payoutCurrency,
        idempotency_key: `payout-${crypto.randomUUID?.() || Date.now()}`,
      })
      setPayoutAmount('')
      setPayoutSuccess('Payout request submitted. It is pending provider processing.')
      await reload()
    } catch (requestError) {
      setPayoutError(getApiErrorMessage(requestError, 'The payout request could not be submitted.'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="mx-auto max-w-5xl">
      <div>
        <p className="text-sm font-semibold text-[var(--color-accent)]">Compensation</p>
        <h2 className="mt-2 text-3xl font-bold text-[var(--color-ink)]">Earnings</h2>
        <p className="mt-2 text-sm text-[var(--color-muted)]">Confirmed payments, available balance, and payout requests.</p>
      </div>
      {error && <p role="alert" className="mt-5 text-sm text-[var(--color-danger)]">{error}</p>}
      {loading ? (
        <Card className="mt-7 p-6 text-sm text-[var(--color-muted)]">Loading financial information…</Card>
      ) : (
        <>
          <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ['Confirmed earnings', summary?.total_confirmed],
              ['Available balance', summary?.available_balance],
              ['Pending earnings', summary?.pending_earnings],
              ['Completed payouts', summary?.completed_payouts],
            ].map(([label, value]) => (
              <Card key={label} className="p-5">
                <CircleDollarSign size={20} className="text-[var(--color-action)]" />
                <p className="mt-3 text-xs font-semibold text-[var(--color-muted)]">{label}</p>
                <p className="mt-1 text-2xl font-bold text-[var(--color-ink)]">
                  <CurrencyAmounts amounts={value} />
                </p>
              </Card>
            ))}
          </div>
          <Card className="mt-7 p-5 sm:p-6">
            <div className="flex items-center gap-3">
              <WalletCards size={20} className="text-[var(--color-accent)]" />
              <h3 className="font-bold text-[var(--color-ink)]">Request payout</h3>
            </div>
            <p className="mt-2 text-sm text-[var(--color-muted)]">Real payout processing is not activated in this phase.</p>
            {payoutError && <p role="alert" className="mt-4 text-sm text-[var(--color-danger)]">{payoutError}</p>}
            {payoutSuccess && <p role="status" className="mt-4 text-sm text-[var(--color-success)]">{payoutSuccess}</p>}
            <form onSubmit={requestPayout} className="mt-4 flex flex-col gap-3 sm:flex-row">
              <Input
                id="payout-amount"
                label="Amount"
                type="number"
                min="0.01"
                step="0.01"
                value={payoutAmount}
                onChange={(event) => setPayoutAmount(event.target.value)}
              />
              <label className="text-sm">
                <span className="mb-2 block font-semibold">Currency</span>
                <select
                  value={payoutCurrency}
                  onChange={(event) => setPayoutCurrency(event.target.value)}
                  className="h-11 rounded-[var(--radius-md)] border border-[var(--color-border)] px-3"
                >
                  <option value="USD">USD</option>
                  <option value="INR">INR</option>
                  <option value="EUR">EUR</option>
                </select>
              </label>
              <Button type="submit" disabled={submitting} className="sm:mt-[28px]">
                {submitting ? 'Submitting…' : 'Request payout'}
              </Button>
            </form>
          </Card>
          <div className="mt-7 grid gap-5 lg:grid-cols-2">
            <Card className="p-5">
              <h3 className="font-bold text-[var(--color-ink)]">Transaction-linked earnings</h3>
              {earnings.length ? earnings.map((item) => (
                <div key={item.id} className="mt-4 border-t border-[var(--color-border)] pt-4">
                  <p className="text-sm font-semibold">{item.currency} {item.unpaid_amount || item.net_amount} · {item.status}</p>
                  <p className="mt-1 text-xs text-[var(--color-muted)]">Collaboration {item.collaboration}</p>
                </div>
              )) : <p className="mt-3 text-sm text-[var(--color-muted)]">No confirmed or pending earnings.</p>}
            </Card>
            <Card className="p-5">
              <h3 className="font-bold text-[var(--color-ink)]">Payout history</h3>
              {payouts.length ? payouts.map((item) => (
                <div key={item.id} className="mt-4 border-t border-[var(--color-border)] pt-4">
                  <p className="text-sm font-semibold">{item.currency} {item.amount} · {item.status}</p>
                  {item.provider_reference && <p className="mt-1 text-xs text-[var(--color-muted)]">Reference: {item.provider_reference}</p>}
                </div>
              )) : <p className="mt-3 text-sm text-[var(--color-muted)]">No payout requests.</p>}
            </Card>
          </div>
        </>
      )}
    </div>
  )
}
