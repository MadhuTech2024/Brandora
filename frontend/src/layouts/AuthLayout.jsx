import { motion } from 'motion/react'
import { Link } from 'react-router-dom'

import { Logo } from '../components/common/Logo'

export function AuthLayout({ children, title, description }) {
  return (
    <main className="min-h-screen bg-[var(--color-surface-subtle)]">
      <div className="grid min-h-screen lg:grid-cols-[minmax(320px,0.85fr)_minmax(520px,1.15fr)]">
        <section className="hidden bg-[var(--color-brand)] px-12 py-10 text-white lg:flex lg:flex-col lg:justify-between">
          <Logo inverse />
          <div className="max-w-md">
            <p className="text-sm font-semibold text-[#87D8CC]">AdConnect marketplace</p>
            <h1 className="mt-4 text-4xl font-bold leading-tight tracking-tight">
              Where brands meet creativity.
            </h1>
            <p className="mt-5 text-base leading-7 text-slate-300">
              A focused workspace for thoughtful collaborations, clear briefs, and
              professional creator partnerships.
            </p>
          </div>
          <p className="text-xs text-slate-400">Secure account access for AdConnect.</p>
        </section>

        <section className="flex items-center justify-center px-5 py-8 sm:px-8 lg:px-12">
          <motion.div
            className="w-full max-w-md"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="mb-8 lg:hidden">
              <Logo />
            </div>
            <h2 className="text-3xl font-bold tracking-tight text-[var(--color-ink)]">{title}</h2>
            <p className="mt-3 text-sm leading-6 text-[var(--color-muted)]">{description}</p>
            <div className="mt-8">{children}</div>
            <p className="mt-8 text-center text-xs text-[var(--color-muted)]">
              <Link to="/" className="font-semibold text-[var(--color-action)] hover:underline">
                Return to AdConnect
              </Link>
            </p>
          </motion.div>
        </section>
      </div>
    </main>
  )
}
