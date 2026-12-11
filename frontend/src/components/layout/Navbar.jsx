import { Menu, X } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import { Logo } from '../common/Logo'
import { Button } from '../ui/Button'

const navigation = [
  { label: 'Home', to: '/#home' },
  { label: 'Discover Creators', to: '/#creators' },
  { label: 'For Brands', to: '/#businesses' },
  { label: 'For Creators', to: '/#creators-section' },
  { label: 'How it works', to: '/#how-it-works' },
]

export function Navbar() {
  const [isOpen, setIsOpen] = useState(false)
  const [isScrolled, setIsScrolled] = useState(false)
  const reduceMotion = useReducedMotion()

  useEffect(() => {
    const updateScrollState = () => setIsScrolled(window.scrollY > 12)
    updateScrollState()
    window.addEventListener('scroll', updateScrollState, { passive: true })
    return () => window.removeEventListener('scroll', updateScrollState)
  }, [])

  useEffect(() => {
    if (!isOpen) return undefined

    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setIsOpen(false)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [isOpen])

  return (
    <header
      className={`sticky top-0 z-50 border-b bg-white/95 backdrop-blur transition-[border-color,box-shadow,background-color] duration-200 ${
        isScrolled
          ? 'border-[var(--color-border)] shadow-[0_6px_24px_rgba(23,38,61,0.06)]'
          : 'border-[var(--color-border)] shadow-none'
      }`}
    >
      <div className="mx-auto flex h-20 max-w-7xl items-center justify-between px-5 sm:px-8 lg:px-10">
        <Logo />

        <nav className="hidden items-center gap-7 lg:flex" aria-label="Primary navigation">
          {navigation.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="text-sm font-medium text-[var(--color-muted)] transition-colors hover:text-[var(--color-action)]"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-3 lg:flex">
          <Link
            to="/login"
            className="rounded-[var(--radius-md)] px-4 py-2 text-sm font-semibold text-[var(--color-ink)] hover:bg-[var(--color-brand-soft)]"
          >
            Sign in
          </Link>
          <Button as={Link} to="/register">
            Get started
          </Button>
        </div>

        <button
          type="button"
          className="grid h-10 w-10 place-items-center rounded-[var(--radius-md)] text-[var(--color-ink)] hover:bg-[var(--color-brand-soft)] lg:hidden"
          onClick={() => setIsOpen((current) => !current)}
          aria-expanded={isOpen}
          aria-controls="mobile-navigation"
          aria-label={isOpen ? 'Close navigation menu' : 'Open navigation menu'}
        >
          {isOpen ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>

      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.nav
            id="mobile-navigation"
            className="overflow-hidden border-t border-slate-200 bg-white px-5 lg:hidden"
            aria-label="Mobile navigation"
            initial={reduceMotion ? false : { opacity: 0, height: 0, y: -8 }}
            animate={{ opacity: 1, height: 'auto', y: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, height: 0, y: -8 }}
            transition={{ duration: reduceMotion ? 0 : 0.22, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="mx-auto flex max-w-7xl flex-col gap-1 py-5">
              {navigation.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  className="rounded-[var(--radius-md)] px-3 py-3 text-sm font-medium text-[var(--color-ink)] hover:bg-[var(--color-brand-soft)]"
                  onClick={() => setIsOpen(false)}
                >
                  {item.label}
                </Link>
              ))}
              <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-200 pt-5">
                <Link
                  to="/login"
                  className="inline-flex h-11 items-center justify-center rounded-[var(--radius-md)] border border-[var(--color-border)] text-sm font-semibold text-[var(--color-ink)]"
                >
                  Sign in
                </Link>
                <Link
                  to="/register"
                  className="inline-flex h-11 items-center justify-center rounded-[var(--radius-md)] bg-[var(--color-action)] text-sm font-semibold text-white"
                >
                  Get started
                </Link>
              </div>
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  )
}
