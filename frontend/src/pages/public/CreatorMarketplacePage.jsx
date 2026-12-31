import { Container } from '../../components/ui/Container'
import { CampaignMarketplace } from '../../components/marketplace/CampaignMarketplace'
import { useAuth } from '../../hooks/useAuth'

export function CreatorMarketplacePage() {
  const { user } = useAuth()
  const content = <Container><CampaignMarketplace /></Container>
  const className = 'min-h-[70vh] bg-[var(--color-surface-subtle)] py-10 sm:py-14'

  if (user?.role === 'CREATOR') {
    return <div className={className}>{content}</div>
  }

  return (
    <main className={className}>{content}</main>
  )
}
