import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { LockKeyhole, X } from 'lucide-react'
import { useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'

import { Button } from '../ui/Button'

export function CollaborationPrompt({ open, onClose }) {
  const reduceMotion = useReducedMotion()
  const location = useLocation()
  const next = encodeURIComponent(`${location.pathname}${location.search}`)

  useEffect(() => {
    if (!open) return undefined

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, onClose])

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[70] grid place-items-center bg-[rgba(15,27,45,0.55)] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="collaboration-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) onClose()
          }}
        >
          <motion.div
            className="w-full max-w-md rounded-[var(--radius-lg)] bg-white p-6 shadow-[var(--shadow-modal)]"
            initial={reduceMotion ? false : { opacity: 0, y: 16, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.985 }}
            transition={{ duration: reduceMotion ? 0 : 0.22, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="flex items-start justify-between gap-4">
              <span className="grid h-11 w-11 place-items-center rounded-[var(--radius-md)] bg-[var(--color-action-soft)] text-[var(--color-action)]">
                <LockKeyhole size={20} />
              </span>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close collaboration prompt"
                className="grid h-9 w-9 place-items-center rounded-[var(--radius-md)] text-[var(--color-muted)] hover:bg-[var(--color-brand-soft)]"
              >
                <X size={18} />
              </button>
            </div>
            <h2 id="collaboration-title" className="mt-5 text-xl font-bold text-[var(--color-ink)]">
              Sign in to send a request
            </h2>
            <p className="mt-3 text-sm leading-6 text-[var(--color-muted)]">
              Collaboration requests will be available after advertiser authentication is
              implemented. Sign in or create an advertiser account to continue in a future
              release.
            </p>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <Button as={Link} to={`/login?next=${next}`} className="flex-1">
                Sign in
              </Button>
              <Button as={Link} to="/register" variant="secondary" className="flex-1">
                Create account
              </Button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
