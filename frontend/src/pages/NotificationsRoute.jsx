import { Navigate } from 'react-router-dom'

import { AdvertiserLayout } from '../layouts/AdvertiserLayout'
import { CreatorLayout } from '../layouts/CreatorLayout'
import { NotificationsPage } from './NotificationsPage'
import { useAuth } from '../hooks/useAuth'

export function NotificationsRoute() {
  const { user } = useAuth()
  if (user?.role === 'CREATOR') {
    return (
      <CreatorLayout>
        <NotificationsPage />
      </CreatorLayout>
    )
  }
  if (user?.role === 'ADVERTISER') {
    return (
      <AdvertiserLayout>
        <NotificationsPage />
      </AdvertiserLayout>
    )
  }
  return <Navigate to="/unauthorized" replace />
}
