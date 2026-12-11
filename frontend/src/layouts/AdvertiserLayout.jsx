import { useState } from 'react'
import { Outlet } from 'react-router-dom'

import { AdvertiserHeader } from '../components/advertiser/AdvertiserHeader'
import { AdvertiserSidebar } from '../components/advertiser/AdvertiserSidebar'

export function AdvertiserLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false)

  return (
    <div className="flex min-h-screen bg-[var(--color-surface-subtle)]">
      <AdvertiserSidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="min-w-0 flex-1">
        <AdvertiserHeader onMenu={() => setSidebarOpen(true)} />
        <main className="p-5 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
