import { Navigate, Outlet } from 'react-router-dom'

import { useAuth } from '../../hooks/useAuth'
import { getRoleHome } from '../../utils/authHelpers'
import { AuthLoadingState } from './AuthLoadingState'

export function RoleBasedRoute({ allowedRole }) {
  const { isLoading, user } = useAuth()

  if (isLoading) return <AuthLoadingState />
  if (!user) return <Navigate to="/login" replace />
  if (user.role !== allowedRole) {
    return <Navigate to={getRoleHome(user.role)} replace />
  }
  return <Outlet />
}
