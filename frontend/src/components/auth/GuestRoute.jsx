import { Navigate, Outlet, useLocation } from 'react-router-dom'

import { useAuth } from '../../hooks/useAuth'
import { getRoleHome, getSafeRedirect, hasValidRole } from '../../utils/authHelpers'
import { AuthLoadingState } from './AuthLoadingState'

export function GuestRoute() {
  const { isAuthenticated, isLoading, user } = useAuth()
  const location = useLocation()

  if (isLoading) return <AuthLoadingState />
  if (isAuthenticated && hasValidRole(user?.role)) {
    const destination = getSafeRedirect(location.search) || getRoleHome(user.role)
    return <Navigate to={destination} replace />
  }
  return <Outlet />
}
