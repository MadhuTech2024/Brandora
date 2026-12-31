import { ChevronDown, LogOut, Menu, UserRound } from 'lucide-react'
import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

import { useAuth } from '../../hooks/useAuth'
import { getApiErrorMessage } from '../../utils/authHelpers'
import { LanguageSelector } from '../i18n/LanguageSelector'

const titles = [
  ['/notifications', 'Notifications'],
  ['/advertiser/campaigns/new', 'Create Campaign'],
  ['/advertiser/campaigns', 'Campaigns'],
  ['/advertiser/discover', 'Discover Creators'],
  ['/advertiser/saved', 'Saved Creators'],
  ['/advertiser/requests', 'Collaboration Requests'],
  ['/advertiser/applications', 'Campaign Applications'],
  ['/advertiser/deliverables', 'Deliverables'],
  ['/advertiser/reviews', 'Reviews'],
  ['/advertiser/payments', 'Payments'],
  ['/advertiser/messages', 'Messages'],
  ['/advertiser/analytics', 'Analytics'],
  ['/advertiser/portfolio', 'Portfolio'],
  ['/advertiser/profile', 'Business Profile'],
  ['/advertiser/settings', 'Settings'],
  ['/advertiser', 'Overview'],
]

export function AdvertiserHeader({ onMenu }) {
  const { user, logout } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [menuOpen, setMenuOpen] = useState(false)
  const title =
    titles.find(([path]) =>
      path === '/advertiser'
        ? location.pathname === '/advertiser'
        : location.pathname.startsWith(path),
    )?.[1] || 'Advertiser workspace'

  const handleLogout = async () => {
    try {
      await logout()
      navigate('/login', { replace: true })
    } catch (error) {
      navigate('/login', {
        replace: true,
        state: {
          notice: `You are signed out on this device, but the server could not confirm session revocation. ${getApiErrorMessage(error)}`,
        },
      })
    }
  }

  return (
    <header className="sticky top-0 z-40 flex h-16 items-center justify-between border-b border-[var(--color-border)] bg-white px-5 lg:px-8">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onMenu}
          aria-label="Open navigation"
          className="grid h-10 w-10 place-items-center rounded-[var(--radius-md)] text-[var(--color-muted)] hover:bg-[var(--color-brand-soft)] lg:hidden"
        >
          <Menu size={20} />
        </button>
        <div>
          <p className="text-xs text-[var(--color-muted)]">Advertiser workspace</p>
          <h1 className="text-lg font-bold text-[var(--color-ink)]">{title}</h1>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <LanguageSelector />
      <div className="relative">
        <button
          type="button"
          onClick={() => setMenuOpen((current) => !current)}
          aria-expanded={menuOpen}
          className="flex items-center gap-2 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-white px-3 py-2 text-sm font-semibold text-[var(--color-ink)]"
        >
          <span className="grid h-7 w-7 place-items-center rounded-full bg-[var(--color-action-soft)] text-[var(--color-action)]">
            <UserRound size={15} />
          </span>
          <span className="hidden max-w-32 truncate sm:block">{user?.full_name || user?.email}</span>
          <ChevronDown size={15} />
        </button>
        {menuOpen && (
          <div className="absolute right-0 top-12 z-30 w-52 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-white p-2 shadow-[var(--shadow-card-hover)]">
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false)
                navigate('/advertiser/profile')
              }}
              className="flex w-full items-center gap-2 rounded-[var(--radius-sm)] px-3 py-2 text-left text-sm text-[var(--color-ink)] hover:bg-[var(--color-brand-soft)]"
            >
              <UserRound size={16} /> Business profile
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="flex w-full items-center gap-2 rounded-[var(--radius-sm)] px-3 py-2 text-left text-sm text-[var(--color-danger)] hover:bg-[var(--color-danger-soft)]"
            >
              <LogOut size={16} /> Sign out
            </button>
          </div>
        )}
      </div>
      </div>
    </header>
  )
}
