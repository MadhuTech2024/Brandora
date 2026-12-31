import { LogOut, UserRound, X } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useContext, useEffect } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'

import { Logo } from '../common/Logo'
import { AuthContext } from '../../context/authContext'
import { useOptionalNotifications } from '../../hooks/useNotifications'
import { getApiErrorMessage } from '../../utils/authHelpers'

function SidebarContent({ groups, roleLabel, navLabel, profilePath, onNavigate }) {
  const { unreadCount } = useOptionalNotifications()
  const auth = useContext(AuthContext)
  const navigate = useNavigate()
  const user = auth?.user

  const displayName =
    user?.creator_display_name || user?.business_name || user?.full_name || user?.email || roleLabel
  const initials = (displayName || 'B').trim().charAt(0).toUpperCase()

  const handleLogout = async () => {
    if (!auth?.logout) return
    onNavigate?.()
    try {
      await auth.logout()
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
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-5">
        <Logo inverse />
        <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-[#5cd1bf]">
          {roleLabel}
        </span>
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4" aria-label={navLabel}>
        {groups.map((group) => (
          <div key={group.title}>
            <p className="px-3 pb-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-slate-400">
              {group.title}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={onNavigate}
                    aria-label={
                      item.label === 'Notifications' && unreadCount > 0
                        ? `Notifications, ${unreadCount > 99 ? '99+' : unreadCount} unread`
                        : undefined
                    }
                    className={({ isActive }) =>
                      `group relative flex items-center gap-3 rounded-[var(--radius-md)] px-3 py-2.5 text-sm font-medium transition-colors duration-150 ${
                        isActive
                          ? 'bg-white/12 text-white shadow-xs'
                          : 'text-slate-300 hover:bg-white/7 hover:text-white'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <span
                          aria-hidden="true"
                          className={`absolute left-0 top-2 bottom-2 w-0.5 rounded-full transition-opacity duration-150 ${
                            isActive ? 'bg-[#5cd1bf] opacity-100' : 'opacity-0'
                          }`}
                        />
                        <Icon
                          size={18}
                          className={`shrink-0 transition-colors ${
                            isActive ? 'text-[#5cd1bf]' : 'text-slate-400 group-hover:text-slate-200'
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                        {item.label === 'Notifications' && unreadCount > 0 && (
                          <span
                            aria-hidden="true"
                            className="ml-auto rounded-full bg-[var(--color-action)] px-2 py-0.5 text-xs font-bold text-white"
                          >
                            {unreadCount > 99 ? '99+' : unreadCount}
                          </span>
                        )}
                      </>
                    )}
                  </NavLink>
                )
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-white/10 p-3">
        {user ? (
          <div className="flex items-center gap-3 rounded-[var(--radius-md)] bg-white/6 p-2.5">
            <NavLink
              to={profilePath}
              onClick={onNavigate}
              className="flex min-w-0 flex-1 items-center gap-2.5 rounded-[var(--radius-sm)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
            >
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#249b8a]/25 text-sm font-bold text-[#5cd1bf]">
                {initials || <UserRound size={16} />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-white">
                  {displayName}
                </span>
                <span className="block truncate text-xs text-slate-400">
                  {user.email || roleLabel}
                </span>
              </span>
            </NavLink>
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Sign out"
              title="Sign out"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-[var(--radius-sm)] text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
            >
              <LogOut size={16} />
            </button>
          </div>
        ) : (
          <div className="rounded-[var(--radius-md)] border border-white/10 px-3.5 py-3">
            <p className="text-xs font-semibold text-[#5cd1bf]">{roleLabel} workspace</p>
            <p className="mt-1 text-xs leading-5 text-slate-400">
              Brandora collaboration hub
            </p>
          </div>
        )}
      </div>
    </div>
  )
}

export function WorkspaceSidebar({
  open,
  onClose,
  groups,
  roleLabel,
  navLabel,
  profilePath,
}) {
  const reduceMotion = useReducedMotion()

  useEffect(() => {
    if (!open) return undefined
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, onClose])

  return (
    <>
      <aside className="hidden h-screen w-72 shrink-0 flex-col bg-[var(--color-brand)] lg:flex">
        <SidebarContent
          groups={groups}
          roleLabel={roleLabel}
          navLabel={navLabel}
          profilePath={profilePath}
        />
      </aside>
      <AnimatePresence>
        {open && (
          <>
            <motion.button
              type="button"
              aria-label="Close navigation"
              className="fixed inset-0 z-40 bg-[rgba(15,27,45,0.52)] backdrop-blur-[1px] lg:hidden"
              initial={reduceMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reduceMotion ? 0 : 0.18 }}
              onClick={onClose}
            />
            <motion.aside
              className="fixed inset-y-0 left-0 z-50 flex w-[min(84vw,290px)] flex-col bg-[var(--color-brand)] shadow-2xl lg:hidden"
              initial={reduceMotion ? false : { x: -24, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={reduceMotion ? { opacity: 0 } : { x: -24, opacity: 0 }}
              transition={{ duration: reduceMotion ? 0 : 0.2, ease: [0.22, 1, 0.36, 1] }}
            >
              <button
                type="button"
                onClick={onClose}
                aria-label="Close navigation"
                className="absolute right-3 top-4 z-10 grid h-9 w-9 place-items-center rounded-[var(--radius-md)] text-slate-300 hover:bg-white/10 hover:text-white"
              >
                <X size={19} />
              </button>
              <SidebarContent
                groups={groups}
                roleLabel={roleLabel}
                navLabel={navLabel}
                profilePath={profilePath}
                onNavigate={onClose}
              />
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  )
}
