import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { X } from 'lucide-react'
import { useEffect } from 'react'

import { Button } from '../ui/Button'
import { FilterPanel } from './FilterPanel'

export function FilterDrawer({ open, onClose, filters, onChange, onReset, hasFilters }) {
  const reduceMotion = useReducedMotion()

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
        <>
          <motion.button
            type="button"
            aria-label="Close filters"
            className="fixed inset-0 z-40 bg-[rgba(15,27,45,0.45)] lg:hidden"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-labelledby="filter-title"
            className="fixed inset-y-0 right-0 z-50 w-[min(92vw,390px)] overflow-y-auto bg-white p-5 shadow-[var(--shadow-modal)] lg:hidden"
            initial={reduceMotion ? false : { opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, x: 24 }}
            transition={{ duration: reduceMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="flex items-center justify-between">
              <h2 id="filter-title" className="text-lg font-bold text-[var(--color-ink)]">
                Filter creators
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close filters"
                className="grid h-10 w-10 place-items-center rounded-[var(--radius-md)] text-[var(--color-muted)] hover:bg-[var(--color-brand-soft)]"
              >
                <X size={20} />
              </button>
            </div>
            <div className="mt-6">
              <FilterPanel
                filters={filters}
                onChange={onChange}
                onReset={onReset}
                hasFilters={hasFilters}
                idPrefix="mobile"
              />
            </div>
            <Button className="mt-6 w-full" onClick={onClose}>
              Show results
            </Button>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  )
}
