import { useState } from 'react'
import { Outlet } from 'react-router-dom'

import { CreatorHeader } from '../components/creator/CreatorHeader'
import { CreatorSidebar } from '../components/creator/CreatorSidebar'

export function CreatorLayout({ children }) {
  const [sidebarOpen, setSidebarOpen] = useState(false)

  return (
    <div className="flex h-screen overflow-hidden bg-[var(--color-surface-subtle)]">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[100] focus:rounded-md focus:bg-white focus:px-4 focus:py-2">
        Skip to content
      </a>
      <CreatorSidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="min-w-0 flex-1 overflow-hidden">
        <CreatorHeader onMenu={() => setSidebarOpen(true)} />
        <main id="main-content" className="h-[calc(100vh-4rem)] overflow-y-auto p-5 lg:p-8">
          {children ?? <Outlet />}
        </main>
      </div>
    </div>
  )
}
