import { Outlet } from 'react-router-dom'

import { Footer } from '../components/layout/Footer'
import { Navbar } from '../components/layout/Navbar'

export function PublicLayout() {
  return (
    <div className="min-h-screen bg-white text-slate-900">
      <Navbar />
      <Outlet />
      <Footer />
    </div>
  )
}
