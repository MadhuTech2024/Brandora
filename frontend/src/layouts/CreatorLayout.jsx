import { useState } from 'react'
import { Outlet } from 'react-router-dom'

import { CreatorHeader } from '../components/creator/CreatorHeader'
import { CreatorSidebar } from '../components/creator/CreatorSidebar'

export function CreatorLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false)

  return (
    <div className="flex min-h-screen bg-[var(--color-surface-subtle)]">
      <CreatorSidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="min-w-0 flex-1">
        <CreatorHeader onMenu={() => setSidebarOpen(true)} />
        <main className="p-5 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
