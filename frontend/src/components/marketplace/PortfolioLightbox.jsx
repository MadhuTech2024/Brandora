import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useEffect } from 'react'

export function PortfolioLightbox({ item, items, onClose, onChange }) {
  const reduceMotion = useReducedMotion()
  const currentIndex = items.findIndex((entry) => entry.id === item?.id)

  useEffect(() => {
    if (!item) return undefined

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose()
      if (event.key === 'ArrowLeft' && currentIndex > 0) {
        onChange(items[currentIndex - 1])
      }
      if (event.key === 'ArrowRight' && currentIndex < items.length - 1) {
        onChange(items[currentIndex + 1])
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [currentIndex, item, items, onChange, onClose])

  return (
    <AnimatePresence>
      {item && (
        <motion.div
          className="fixed inset-0 z-[70] grid place-items-center bg-[rgba(15,27,45,0.82)] p-4 sm:p-8"
          role="dialog"
          aria-modal="true"
          aria-labelledby="portfolio-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) onClose()
          }}
        >
          <motion.div
            className="relative max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-[var(--radius-lg)] bg-white shadow-[var(--shadow-modal)]"
            initial={reduceMotion ? false : { opacity: 0, y: 18, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.985 }}
            transition={{ duration: reduceMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
          >
            <button
              type="button"
              onClick={onClose}
              aria-label="Close portfolio preview"
              className="absolute right-3 top-3 z-10 grid h-10 w-10 place-items-center rounded-full bg-white/95 text-[var(--color-ink)] shadow-md hover:bg-[var(--color-brand-soft)]"
            >
              <X size={20} />
            </button>
            <img
              src={item.image}
              alt={item.title}
              className="max-h-[68vh] w-full object-cover"
            />
            <div className="p-5 sm:p-7">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[var(--color-action)]">
                <span>{item.category}</span>
                <span aria-hidden="true">·</span>
                <span>{item.platform}</span>
              </div>
              <h2 id="portfolio-title" className="mt-2 text-2xl font-bold text-[var(--color-ink)]">
                {item.title}
              </h2>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--color-muted)]">
                {item.description}
              </p>
            </div>
            {items.length > 1 && (
              <div className="absolute inset-y-0 left-0 right-0 hidden items-center justify-between px-3 sm:flex">
                <button
                  type="button"
                  onClick={() => currentIndex > 0 && onChange(items[currentIndex - 1])}
                  disabled={currentIndex === 0}
                  aria-label="Previous portfolio item"
                  className="grid h-11 w-11 place-items-center rounded-full bg-white/95 text-[var(--color-ink)] shadow-md disabled:opacity-40"
                >
                  <ChevronLeft size={21} />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    currentIndex < items.length - 1 && onChange(items[currentIndex + 1])
                  }
                  disabled={currentIndex === items.length - 1}
                  aria-label="Next portfolio item"
                  className="grid h-11 w-11 place-items-center rounded-full bg-white/95 text-[var(--color-ink)] shadow-md disabled:opacity-40"
                >
                  <ChevronRight size={21} />
                </button>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
