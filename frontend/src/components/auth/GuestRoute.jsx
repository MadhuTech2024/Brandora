import { Navigate, Outlet } from 'react-router-dom'

import { useAuth } from '../../hooks/useAuth'
import { getRoleHome } from '../../utils/authHelpers'
import { AuthLoadingState } from './AuthLoadingState'

export function GuestRoute() {
  const { isAuthenticated, isLoading, user } = useAuth()

  if (isLoading) return <AuthLoadingState />
  if (isAuthenticated) return <Navigate to={getRoleHome(user.role)} replace />
  return <Outlet />
}
