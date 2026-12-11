import { Sparkles } from 'lucide-react'

import { Card } from '../../components/ui/Card'

export function CreatorOpportunitiesPage() {
  return (
    <div className="mx-auto max-w-5xl">
      <div>
        <p className="text-sm font-semibold text-[var(--color-accent)]">Campaign discovery</p>
        <h2 className="mt-2 text-3xl font-bold text-[var(--color-ink)]">Opportunities</h2>
        <p className="mt-2 text-sm text-[var(--color-muted)]">
          Public campaign discovery is not available yet.
        </p>
      </div>
      <Card className="mt-7 p-6">
        <span className="grid h-11 w-11 place-items-center rounded-[var(--radius-md)] bg-[var(--color-accent-soft)] text-[var(--color-accent)]">
          <Sparkles size={20} />
        </span>
        <h3 className="mt-5 font-bold text-[var(--color-ink)]">Campaign applications are not supported</h3>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--color-muted)]">
          Advertiser campaigns are currently private and the backend does not store creator
          applications or public campaign eligibility. This page does not show fake opportunities
          or offer an application action.
        </p>
      </Card>
    </div>
  )
}
