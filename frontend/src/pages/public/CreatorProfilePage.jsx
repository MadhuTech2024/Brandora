import {
  ArrowLeft,
  CalendarDays,
  Check,
  Globe2,
  MapPin,
  Play,
  Users,
} from 'lucide-react'
import { useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'

import { CollaborationPrompt } from '../../components/marketplace/CollaborationPrompt'
import { PortfolioLightbox } from '../../components/marketplace/PortfolioLightbox'
import { Reveal } from '../../components/motion/Reveal'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Container } from '../../components/ui/Container'
import { creators, formatAudience, formatPrice } from '../../data/creators'

const platformIcons = {
  Instagram: Globe2,
  TikTok: Play,
  YouTube: Play,
}

export function CreatorProfilePage() {
  const { creatorId } = useParams()
  const creator = creators.find((entry) => entry.id === creatorId)
  const [selectedPortfolio, setSelectedPortfolio] = useState(null)
  const [promptOpen, setPromptOpen] = useState(false)

  if (!creator) return <Navigate to="/creators" replace />

  return (
    <main className="min-h-[70vh] bg-[var(--color-surface-subtle)]">
      <section className="relative h-[270px] overflow-hidden bg-[var(--color-brand)] sm:h-[330px]">
        <img
          src={creator.coverImage}
          alt=""
          className="h-full w-full object-cover opacity-45"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[rgba(15,27,45,0.8)] to-transparent" />
        <Container className="absolute inset-x-0 bottom-0 pb-7">
          <Link
            to="/creators"
            className="inline-flex items-center gap-2 text-sm font-semibold text-white/85 hover:text-white"
          >
            <ArrowLeft size={16} /> Back to creators
          </Link>
        </Container>
      </section>

      <Container className="-mt-14 pb-16 sm:-mt-20">
        <Reveal>
          <div className="relative rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-white p-5 shadow-[var(--shadow-card)] sm:p-7">
            <div className="flex flex-col gap-6 sm:flex-row sm:items-end">
              <img
                src={creator.image}
                alt={creator.name}
                className="h-28 w-28 rounded-[var(--radius-lg)] border-4 border-white object-cover shadow-md sm:h-36 sm:w-36"
              />
              <div className="flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="action">{creator.category}</Badge>
                  <Badge variant="accent">{creator.availability}</Badge>
                </div>
                <h1 className="mt-3 text-3xl font-bold tracking-tight text-[var(--color-ink)] sm:text-4xl">
                  {creator.name}
                </h1>
                <p className="mt-2 flex items-center gap-1 text-sm text-[var(--color-muted)]">
                  <MapPin size={15} /> {creator.location}
                </p>
              </div>
              <Button onClick={() => setPromptOpen(true)}>Send Collaboration Request</Button>
            </div>
          </div>
        </Reveal>

        <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="space-y-8">
            <Reveal>
              <section>
                <h2 className="text-xl font-bold text-[var(--color-ink)]">About {creator.name}</h2>
                <p className="mt-4 max-w-3xl text-base leading-7 text-[var(--color-muted)]">
                  {creator.introduction}
                </p>
                <div className="mt-6 grid gap-3 sm:grid-cols-3">
                  <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-white p-4">
                    <Users size={18} className="text-[var(--color-action)]" />
                    <p className="mt-3 text-lg font-bold text-[var(--color-ink)]">
                      {formatAudience(creator.audience)}
                    </p>
                    <p className="text-xs text-[var(--color-muted)]">Combined audience</p>
                  </div>
                  <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-white p-4">
                    <CalendarDays size={18} className="text-[var(--color-accent)]" />
                    <p className="mt-3 text-lg font-bold text-[var(--color-ink)]">
                      {creator.engagement}% 
                    </p>
                    <p className="text-xs text-[var(--color-muted)]">Sample engagement</p>
                  </div>
                  <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-white p-4">
                    <Check size={18} className="text-[var(--color-success)]" />
                    <p className="mt-3 text-lg font-bold text-[var(--color-ink)]">
                      {formatPrice(creator.startingPrice)}
                    </p>
                    <p className="text-xs text-[var(--color-muted)]">Starting price</p>
                  </div>
                </div>
              </section>
            </Reveal>

            <Reveal>
              <section>
                <div className="flex items-end justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-[var(--color-action)]">Selected work</p>
                    <h2 className="mt-1 text-2xl font-bold text-[var(--color-ink)]">Portfolio</h2>
                  </div>
                  <p className="text-xs text-[var(--color-muted)]">Sample work · Click to preview</p>
                </div>
                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  {creator.portfolio.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedPortfolio(item)}
                      className="group overflow-hidden rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-white text-left shadow-[var(--shadow-card)] transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-1 hover:border-[#BDD7F6] hover:shadow-[var(--shadow-card-hover)]"
                    >
                      <div className="aspect-[4/3] overflow-hidden bg-[var(--color-brand-soft)]">
                        <img
                          src={item.image}
                          alt={item.title}
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-350 group-hover:scale-[1.035]"
                        />
                      </div>
                      <div className="p-4">
                        <p className="text-xs font-semibold text-[var(--color-action)]">
                          {item.category} · {item.platform}
                        </p>
                        <h3 className="mt-2 font-bold text-[var(--color-ink)]">{item.title}</h3>
                        <p className="mt-2 line-clamp-2 text-sm leading-6 text-[var(--color-muted)]">
                          {item.description}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            </Reveal>

            <Reveal>
              <section>
                <p className="text-sm font-semibold text-[var(--color-action)]">Services</p>
                <h2 className="mt-1 text-2xl font-bold text-[var(--color-ink)]">
                  Packages and pricing
                </h2>
                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  {creator.services.map((service) => (
                    <Card key={service.name} className="p-5">
                      <div className="flex items-start justify-between gap-4">
                        <h3 className="font-bold text-[var(--color-ink)]">{service.name}</h3>
                        <p className="shrink-0 font-bold text-[var(--color-action)]">
                          {formatPrice(service.price)}
                        </p>
                      </div>
                      <p className="mt-3 text-sm leading-6 text-[var(--color-muted)]">
                        {service.description}
                      </p>
                      <p className="mt-4 border-t border-[var(--color-border)] pt-4 text-xs font-medium text-[var(--color-muted)]">
                        {service.deliverables}
                      </p>
                    </Card>
                  ))}
                </div>
              </section>
            </Reveal>
          </div>

          <aside className="space-y-5">
            <Reveal>
              <Card className="p-5">
                <h2 className="font-bold text-[var(--color-ink)]">Platforms</h2>
                <div className="mt-4 space-y-3">
                  {creator.platforms.map((platform) => {
                    const Icon = platformIcons[platform]
                    return (
                      <div key={platform} className="flex items-center gap-3 text-sm text-[var(--color-muted)]">
                        <span className="grid h-9 w-9 place-items-center rounded-[var(--radius-md)] bg-[var(--color-brand-soft)] text-[var(--color-action)]">
                          <Icon size={17} />
                        </span>
                        {platform}
                      </div>
                    )
                  })}
                </div>
              </Card>
            </Reveal>
            <Reveal delay={0.06}>
              <Card className="p-5">
                <h2 className="font-bold text-[var(--color-ink)]">Collaboration availability</h2>
                <p className="mt-3 text-sm leading-6 text-[var(--color-muted)]">
                  {creator.availability}. Requests are not submitted until authentication and
                  backend integration are available.
                </p>
                <Button className="mt-5 w-full" onClick={() => setPromptOpen(true)}>
                  Send Collaboration Request
                </Button>
              </Card>
            </Reveal>
          </aside>
        </div>
      </Container>

      <PortfolioLightbox
        item={selectedPortfolio}
        items={creator.portfolio}
        onClose={() => setSelectedPortfolio(null)}
        onChange={setSelectedPortfolio}
      />
      <CollaborationPrompt open={promptOpen} onClose={() => setPromptOpen(false)} />
    </main>
  )
}
