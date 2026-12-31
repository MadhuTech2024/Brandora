import { Link } from 'react-router-dom'

import { Logo } from '../common/Logo'
import { Container } from '../ui/Container'

const footerLinks = [
  {
    title: 'Platform',
    links: [
      { label: 'Discover Creators', to: '/creators' },
      { label: 'How it works', to: '/#how-it-works' },
      { label: 'For Brands', to: '/#businesses' },
      { label: 'For creators', to: '/#creators-section' },
    ],
  },
  {
    title: 'Company',
    links: [
      { label: 'About', to: '/about' },
      { label: 'Careers', to: '/careers' },
      { label: 'Contact', to: '/contact' },
      { label: 'Resources', to: '/resources' },
    ],
  },
  {
    title: 'Legal',
    links: [
      { label: 'Privacy', to: '/privacy' },
      { label: 'Terms', to: '/terms' },
      { label: 'Cookie policy', to: '/cookies' },
      { label: 'Community guidelines', to: '/community-guidelines' },
    ],
  },
]

export function Footer() {
  return (
    <footer className="bg-[var(--color-brand-dark)] text-slate-300">
      <Container className="py-14 sm:py-16">
        <div className="grid gap-12 border-b border-slate-800 pb-12 lg:grid-cols-[1.4fr_2fr]">
          <div>
            <Logo inverse />
            <p className="mt-5 max-w-sm text-sm leading-6 text-slate-400">
              A professional marketplace for brands and creators to build
              transparent, high-impact advertising partnerships.
            </p>
            <p className="mt-6 text-xs font-semibold text-[#87D8CC]">
              Built for clear collaboration
            </p>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">
            {footerLinks.map((group) => (
              <div key={group.title}>
                <h2 className="text-sm font-semibold text-white">{group.title}</h2>
                <ul className="mt-4 space-y-3">
                  {group.links.map((link) => (
                    <li key={link.to}>
                      <Link
                        to={link.to}
                        className="text-sm text-slate-400 transition-colors hover:text-white"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-3 pt-7 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <p>&copy; 2026 Brandora. All rights reserved.</p>
          <p>Professional creator and brand collaboration marketplace.</p>
        </div>
      </Container>
    </footer>
  )
}
