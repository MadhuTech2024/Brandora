import { Navigate, Outlet, useLocation } from 'react-router-dom'

import { SessionUnavailable } from './SessionUnavailable'
import { useAuth } from '../../hooks/useAuth'
import { AuthLoadingState } from './AuthLoadingState'

export function ProtectedRoute() {
  const { isAuthenticated, isLoading, sessionError, retrySession } = useAuth()
  const location = useLocation()

  if (isLoading) return <AuthLoadingState />
  if (sessionError) {
    return <SessionUnavailable message={sessionError} onRetry={retrySession} />
  }
  if (!isAuthenticated) {
    const destination = `${location.pathname}${location.search}${location.hash}`
    return <Navigate to={`/login?next=${encodeURIComponent(destination)}`} replace />
  }
  return <Outlet />
}
