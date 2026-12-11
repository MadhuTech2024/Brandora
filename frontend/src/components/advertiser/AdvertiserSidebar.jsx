import {
  BarChart3,
  Bookmark,
  BriefcaseBusiness,
  FileCheck2,
  LayoutDashboard,
  Settings,
  UserRound,
  Users,
  X,
} from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { NavLink } from 'react-router-dom'

import { Logo } from '../common/Logo'

const navigation = [
  { label: 'Overview', to: '/advertiser', icon: LayoutDashboard, end: true },
  { label: 'Campaigns', to: '/advertiser/campaigns', icon: BriefcaseBusiness },
  { label: 'Discover Creators', to: '/advertiser/discover', icon: Users },
  { label: 'Saved Creators', to: '/advertiser/saved', icon: Bookmark },
  { label: 'Collaboration Requests', to: '/advertiser/requests', icon: Users },
  { label: 'Deliverables', to: '/advertiser/deliverables', icon: FileCheck2 },
  { label: 'Analytics', to: '/advertiser/analytics', icon: BarChart3 },
  { label: 'Business Profile', to: '/advertiser/profile', icon: UserRound },
  { label: 'Settings', to: '/advertiser/settings', icon: Settings },
]

function SidebarContent({ onNavigate }) {
  return (
    <>
      <div className="px-5 py-6">
        <Logo inverse />
      </div>
      <nav className="flex-1 space-y-1 px-3" aria-label="Advertiser navigation">
        {navigation.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={onNavigate}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-[var(--radius-md)] px-3 py-2.5 text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-white/12 text-white'
                  : 'text-slate-300 hover:bg-white/8 hover:text-white'
              }`
            }
          >
            <item.icon size={18} />
            {item.label}
          </NavLink>
        ))}
      </nav>
      <div className="m-4 rounded-[var(--radius-md)] border border-white/10 p-4">
        <p className="text-xs font-semibold text-[#87D8CC]">Advertiser workspace</p>
        <p className="mt-2 text-xs leading-5 text-slate-400">
          Campaign tools use your authenticated account data.
        </p>
      </div>
    </>
  )
}

export function AdvertiserSidebar({ open, onClose }) {
  return (
    <>
      <aside className="hidden h-screen w-72 shrink-0 flex-col bg-[var(--color-brand)] lg:flex">
        <SidebarContent />
      </aside>
      <AnimatePresence>
        {open && (
          <>
            <motion.button
              type="button"
              aria-label="Close navigation"
              className="fixed inset-0 z-40 bg-[rgba(15,27,45,0.5)] lg:hidden"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={onClose}
            />
            <motion.aside
              className="fixed inset-y-0 left-0 z-50 flex w-[min(86vw,290px)] flex-col bg-[var(--color-brand)] lg:hidden"
              initial={{ x: -24, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: -24, opacity: 0 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            >
              <button
                type="button"
                onClick={onClose}
                aria-label="Close navigation"
                className="absolute right-4 top-5 grid h-9 w-9 place-items-center rounded-[var(--radius-md)] text-slate-300 hover:bg-white/10"
              >
                <X size={19} />
              </button>
              <SidebarContent onNavigate={onClose} />
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  )
}
