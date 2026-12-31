import { AuthLoadingState } from '../components/auth/AuthLoadingState'
import { SessionUnavailable } from '../components/auth/SessionUnavailable'
import { CreatorLayout } from './CreatorLayout'
import { PublicLayout } from './PublicLayout'
import { useAuth } from '../hooks/useAuth'

export function CampaignDiscoveryLayout() {
  const { isLoading, sessionError, retrySession, user } = useAuth()

  if (isLoading) return <AuthLoadingState />
  if (sessionError) {
    return <SessionUnavailable message={sessionError} onRetry={retrySession} />
  }
  if (user?.role === 'CREATOR') return <CreatorLayout />
  return <PublicLayout />
}
