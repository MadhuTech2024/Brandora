import { ArrowRight, MapPin } from 'lucide-react'
import { motion } from 'motion/react'
import { Link } from 'react-router-dom'

import { formatAudience, formatPrice } from '../../data/creators'
import { Badge } from '../ui/Badge'
import { Card } from '../ui/Card'

export function CreatorCard({ creator }) {
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 8 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      whileHover={{ y: -3 }}
      className="h-full"
    >
      <Card className="h-full overflow-hidden transition-[border-color,box-shadow] duration-200 hover:border-[#BDD7F6] hover:shadow-[var(--shadow-card-hover)]">
        <div className="relative aspect-[4/3] overflow-hidden bg-[var(--color-brand-soft)]">
          <motion.img
            src={creator.image}
            alt={`${creator.name}, ${creator.category} creator`}
            loading="lazy"
            className="h-full w-full object-cover"
            whileHover={{ scale: 1.035 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          />
          <Badge variant="action" className="absolute left-4 top-4 bg-white/95">
            {creator.category}
          </Badge>
        </div>
        <div className="p-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-[var(--color-ink)]">{creator.name}</h2>
              <p className="mt-1 flex items-center gap-1 text-xs text-[var(--color-muted)]">
                <MapPin size={13} /> {creator.location}
              </p>
            </div>
            <p className="shrink-0 text-sm font-bold text-[var(--color-ink)]">
              From {formatPrice(creator.startingPrice)}
            </p>
          </div>
          <p className="mt-4 line-clamp-2 text-sm leading-6 text-[var(--color-muted)]">
            {creator.bio}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {creator.platforms.map((platform) => (
              <span
                key={platform}
                className="rounded-full bg-[var(--color-brand-soft)] px-2.5 py-1 text-xs font-medium text-[var(--color-muted)]"
              >
                {platform}
              </span>
            ))}
          </div>
          <div className="mt-5 flex items-center justify-between border-t border-[var(--color-border)] pt-4">
            <div>
              <p className="text-sm font-bold text-[var(--color-ink)]">
                {formatAudience(creator.audience)}
              </p>
              <p className="text-xs text-[var(--color-muted)]">Combined audience</p>
            </div>
            <Link
              to={`/creators/${creator.id}`}
              className="inline-flex items-center gap-1 text-sm font-semibold text-[var(--color-action)] hover:text-[var(--color-action-dark)]"
            >
              View profile <ArrowRight size={15} />
            </Link>
          </div>
        </div>
      </Card>
    </motion.div>
  )
}
