import { CircleDollarSign } from 'lucide-react'

import { Card } from '../../components/ui/Card'

export function CreatorEarningsPage() {
  return (
    <div className="mx-auto max-w-5xl">
      <div>
        <p className="text-sm font-semibold text-[var(--color-accent)]">Compensation</p>
        <h2 className="mt-2 text-3xl font-bold text-[var(--color-ink)]">Earnings</h2>
        <p className="mt-2 text-sm text-[var(--color-muted)]">
          Earnings tracking is not currently available.
        </p>
      </div>
      <Card className="mt-7 p-6">
        <span className="grid h-11 w-11 place-items-center rounded-[var(--radius-md)] bg-[var(--color-brand-soft)] text-[var(--color-action)]">
          <CircleDollarSign size={20} />
        </span>
        <h3 className="mt-5 font-bold text-[var(--color-ink)]">No payment records are stored</h3>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--color-muted)]">
          Collaboration requests may contain proposed compensation, but AdConnect does not yet
          store earned amounts, payouts, invoices, or wallet balances. Proposed compensation is
          never presented as earned income.
        </p>
      </Card>
    </div>
  )
}
