import {
  ArrowRight,
  Check,
  ChevronDown,
  Filter,
  LockKeyhole,
  Play,
  Search,
  ShieldCheck,
  Star,
  WalletCards,
} from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useState } from 'react'
import { Link } from 'react-router-dom'

import { Reveal } from '../../components/motion/Reveal'
import { StaggerGroup, StaggerItem } from '../../components/motion/StaggerGroup'
import { Avatar } from '../../components/ui/Avatar'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Container } from '../../components/ui/Container'
import { SectionHeading } from '../../components/ui/SectionHeading'
import {
  businessBenefits,
  creatorBenefits,
  creators,
  faqs,
  platformFeatures,
  testimonials,
  workflowSteps,
} from '../../data/landingData'

function HeroVisual() {
  return (
    <motion.div
      className="relative mx-auto max-w-[580px] lg:mx-0"
      initial={{ opacity: 0, y: 24, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.55, delay: 0.24, ease: [0.22, 1, 0.36, 1] }}
    >
      <Card className="relative overflow-hidden p-2 sm:p-3">
        <Badge
          variant="neutral"
          className="absolute right-5 top-5 z-10 bg-white/95 sm:right-7 sm:top-7"
        >
          Illustrative preview
        </Badge>
        <div className="overflow-hidden rounded-[calc(var(--radius-lg)-2px)] bg-slate-100">
          <img
            src="/images/hero-workspace.jpg"
            alt="Creative team collaborating around a table"
            className="h-[330px] w-full object-cover sm:h-[430px]"
          />
        </div>
        <div className="absolute left-5 top-5 rounded-xl border border-white/80 bg-white/95 p-3 shadow-lg backdrop-blur sm:left-7 sm:top-7">
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-emerald-100 text-emerald-700">
              <Check size={18} />
            </span>
            <div>
              <p className="text-xs font-medium text-slate-500">Campaign status</p>
              <p className="text-sm font-bold text-slate-900">Content approved</p>
            </div>
          </div>
        </div>
        <div className="absolute bottom-5 right-5 w-52 rounded-xl border border-white/80 bg-white/95 p-4 shadow-lg backdrop-blur sm:bottom-7 sm:right-7 sm:w-56">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500">Campaign reach</p>
            <Badge variant="success">+18%</Badge>
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-950">1.8M</p>
          <div className="mt-3 flex h-12 items-end gap-1.5">
            {[28, 38, 32, 50, 44, 62, 76].map((height, index) => (
              <span
                key={index}
                className="flex-1 rounded-sm bg-indigo-500"
                style={{ height: `${height}%`, opacity: 0.45 + index * 0.07 }}
              />
            ))}
          </div>
        </div>
      </Card>
    </motion.div>
  )
}

function DiscoveryPreview() {
  const previewCreators = creators.slice(0, 2)

  return (
    <section className="border-y border-[var(--color-border)] bg-[var(--color-surface-subtle)] py-16 sm:py-20">
      <Container>
        <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:items-center">
          <Reveal>
            <p className="text-sm font-bold uppercase tracking-[0.18em] text-indigo-600">
              Discovery, without guesswork
            </p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
              Find creators who fit the audience, not just the brief.
            </h2>
            <p className="mt-5 max-w-xl text-base leading-7 text-slate-600">
              Review creator categories, platforms, location, audience size, and starting price
              before planning a collaboration.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              {['Category', 'Platform', 'Audience size', 'Starting price'].map((label) => (
                <span
                  key={label}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700"
                >
                  <Filter size={15} className="text-indigo-600" />
                  {label}
                </span>
              ))}
            </div>
          </Reveal>

          <Reveal delay={0.08}>
            <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-[var(--shadow-card)] sm:p-5">
              <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row">
                <div className="flex h-11 flex-1 items-center gap-3 rounded-lg border border-slate-200 px-3 text-sm text-slate-500">
                  <Search size={18} />
                  Search creators or categories
                </div>
                <div className="flex h-11 items-center justify-center rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white">
                  Demo preview
                </div>
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {previewCreators.map((creator) => (
                  <div key={creator.name} className="flex gap-3 rounded-xl border border-slate-200 p-3">
                    <img
                      src={creator.image}
                      alt=""
                      className="h-20 w-20 shrink-0 rounded-lg object-cover"
                    />
                    <div className="min-w-0">
                      <p className="truncate font-bold text-slate-900">{creator.name}</p>
                      <p className="mt-1 truncate text-xs text-slate-500">{creator.category}</p>
                      <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                        <span className="font-semibold text-slate-700">{creator.followers} followers</span>
                        <span className="text-emerald-700">{creator.engagement} engagement</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-4 flex items-center justify-between text-xs text-slate-500">
                <span>Illustrative profiles only · not live creator data</span>
                <span className="font-semibold text-indigo-600">Advertiser sign-in required</span>
              </div>
            </div>
          </Reveal>
        </div>
      </Container>
    </section>
  )
}

function CreatorCard({ creator }) {
  return (
    <motion.div
      className="h-full"
      whileHover={{ y: -4 }}
      transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
    >
      <Card className="h-full overflow-hidden transition-[border-color,box-shadow] duration-200 hover:border-indigo-200 hover:shadow-[var(--shadow-card-hover)]">
        <div className="relative h-64 overflow-hidden">
          <motion.img
            src={creator.image}
            alt={`${creator.name}, ${creator.category} creator`}
            className="h-full w-full object-cover"
            whileHover={{ scale: 1.035 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          />
        <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-slate-950/70 to-transparent" />
        <div className="absolute bottom-4 left-4 flex gap-2">
          {creator.platforms.map((platform) => (
            <Badge key={platform} className="bg-white/90 text-slate-700 backdrop-blur">
              {platform}
            </Badge>
          ))}
        </div>
      </div>
      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-slate-950">{creator.name}</h3>
            <p className="mt-1 text-sm text-slate-500">{creator.category}</p>
            <p className="mt-3 text-sm leading-6 text-slate-600">{creator.bio}</p>
          </div>
          <Badge variant="success">Available</Badge>
        </div>
        <div className="mt-5 grid grid-cols-3 gap-3 border-y border-slate-100 py-4 text-center">
          <div>
            <p className="text-sm font-bold text-slate-900">{creator.followers}</p>
            <p className="text-xs text-slate-500">Followers</p>
          </div>
          <div className="border-x border-slate-100">
            <p className="text-sm font-bold text-slate-900">{creator.engagement}</p>
            <p className="text-xs text-slate-500">Engagement</p>
          </div>
          <div>
            <p className="text-sm font-bold text-slate-900">{creator.price}</p>
            <p className="text-xs text-slate-500">From</p>
          </div>
        </div>
        <div className="mt-5 flex items-center justify-between">
          <p className="text-sm text-slate-500">{creator.location}</p>
          <Link
            to="/creators"
            className="inline-flex items-center gap-1 text-sm font-semibold text-indigo-600 hover:text-indigo-700"
          >
            View profile <ArrowRight size={15} />
          </Link>
        </div>
        </div>
      </Card>
    </motion.div>
  )
}

function FaqItem({ faq, isOpen, onToggle }) {
  return (
    <div className="border-b border-slate-200">
      <button
        type="button"
        className="flex w-full items-center justify-between gap-6 py-5 text-left"
        onClick={onToggle}
        aria-expanded={isOpen}
      >
        <span className="font-semibold text-slate-900">{faq.question}</span>
        <ChevronDown
          size={20}
          className={`shrink-0 text-slate-500 transition-transform ${isOpen ? 'rotate-180' : ''}`}
        />
      </button>
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <p className="pb-5 pr-10 text-sm leading-6 text-slate-600">{faq.answer}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export function LandingPage() {
  const [openFaq, setOpenFaq] = useState(0)
  const reduceMotion = useReducedMotion()

  return (
    <>
      <section id="home" className="relative overflow-hidden bg-[var(--color-surface-subtle)] py-16 sm:py-20 lg:py-24">
        <Container>
          <div className="grid items-center gap-14 lg:grid-cols-[0.95fr_1.05fr]">
            <div>
              <motion.div
                initial={reduceMotion ? false : { opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: reduceMotion ? 0 : 0.42, ease: [0.22, 1, 0.36, 1] }}
              >
                <Badge variant="action" className="mb-6">
                  Creator collaboration, organized
                </Badge>
              </motion.div>
              <motion.h1
                className="max-w-[680px] text-[2.65rem] font-bold leading-[1.06] tracking-[-0.035em] text-slate-950 sm:text-6xl lg:text-[4.2rem]"
                initial={reduceMotion ? false : { opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: reduceMotion ? 0 : 0.48, delay: reduceMotion ? 0 : 0.06, ease: [0.22, 1, 0.36, 1] }}
              >
                Great brands deserve{' '}
                <span className="text-[var(--color-action)]">great creators.</span>
              </motion.h1>
              <motion.p
                className="mt-6 max-w-xl text-lg leading-8 text-slate-600"
                initial={reduceMotion ? false : { opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: reduceMotion ? 0 : 0.44, delay: reduceMotion ? 0 : 0.13, ease: [0.22, 1, 0.36, 1] }}
              >
                Discover talented creators, build meaningful partnerships, and turn
                creative ideas into campaigns that deliver.
              </motion.p>
              <motion.div
                className="mt-8 flex flex-col gap-3 sm:flex-row"
                initial={reduceMotion ? false : { opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: reduceMotion ? 0 : 0.42, delay: reduceMotion ? 0 : 0.2, ease: [0.22, 1, 0.36, 1] }}
              >
                <Button as={Link} to="/creators" size="lg" className="w-full sm:w-auto">
                  Discover Creators <ArrowRight size={18} />
                </Button>
                <Button as={Link} to="/register" variant="secondary" size="lg" className="w-full sm:w-auto">
                  <Play size={17} fill="currentColor" /> Join as a Creator
                </Button>
              </motion.div>
              <motion.div
                className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm text-slate-500"
                initial={reduceMotion ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: reduceMotion ? 0 : 0.36, delay: reduceMotion ? 0 : 0.28 }}
              >
                <span className="flex items-center gap-2">
                  <Check size={16} className="text-[var(--color-success)]" /> Profile-led discovery
                </span>
                <span className="flex items-center gap-2">
                  <Check size={16} className="text-[var(--color-success)]" /> Clear collaboration workflows
                </span>
              </motion.div>
            </div>
            <HeroVisual />
          </div>
        </Container>
      </section>

      <DiscoveryPreview />

      <section id="how-it-works" className="py-20 sm:py-24">
        <Container>
          <Reveal>
            <SectionHeading
              eyebrow="How Brandora works"
              title="A clear path from first fit to finished work"
              description="Brandora makes each stage of a collaboration understandable for both brands and creators."
            />
          </Reveal>
          <StaggerGroup className="mt-14 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            {workflowSteps.map((step, index) => (
              <StaggerItem key={step.title}>
                <Card className="relative p-6">
                  <span className="absolute right-5 top-5 text-3xl font-bold text-slate-100">
                    0{index + 1}
                  </span>
                  <span className="grid h-11 w-11 place-items-center rounded-xl bg-indigo-50 text-indigo-600">
                    <step.icon size={21} />
                  </span>
                  <h3 className="mt-5 text-lg font-bold text-slate-950">{step.title}</h3>
                  <p className="mt-3 text-sm leading-6 text-slate-600">{step.description}</p>
                </Card>
              </StaggerItem>
            ))}
          </StaggerGroup>
        </Container>
      </section>

      <section id="creators" className="bg-slate-50 py-20 sm:py-24">
        <Container>
          <Reveal className="flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-end">
            <SectionHeading
              eyebrow="Featured creators"
              title="Find the right creative voice"
              description="Fictional sample profiles show the discovery experience. Live creator profiles are available only in the signed-in advertiser workspace."
              align="left"
            />
            <Button as={Link} to="/creators" variant="secondary">
              Explore the marketplace <ArrowRight size={17} />
            </Button>
          </Reveal>
          <StaggerGroup className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {creators.map((creator) => (
              <StaggerItem key={creator.name}>
                <CreatorCard creator={creator} />
              </StaggerItem>
            ))}
          </StaggerGroup>
          <p className="mt-6 text-center text-xs text-slate-400">
            Sample creator profiles for product demonstration.
          </p>
        </Container>
      </section>

      <section className="py-20 sm:py-24">
        <Container>
          <Reveal>
            <SectionHeading
              eyebrow="Built for better work"
              title="The essentials for better collaborations"
              description="Focused tools help both sides manage the work without unnecessary complexity."
            />
          </Reveal>
          <StaggerGroup className="mt-14 grid gap-x-8 gap-y-10 md:grid-cols-2 lg:grid-cols-3">
            {platformFeatures.map((feature) => (
              <StaggerItem key={feature.title}>
                <div className="flex gap-4">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-indigo-100 bg-indigo-50 text-indigo-600">
                    <feature.icon size={20} />
                  </span>
                  <div>
                    <h3 className="font-bold text-slate-950">{feature.title}</h3>
                    <p className="mt-2 text-sm leading-6 text-slate-600">{feature.description}</p>
                  </div>
                </div>
              </StaggerItem>
            ))}
          </StaggerGroup>
        </Container>
      </section>

      <section id="businesses" className="bg-slate-950 py-20 sm:py-24">
        <Container>
          <Reveal className="grid gap-12 lg:grid-cols-2 lg:items-center">
            <div>
              <Badge variant="accent">For businesses</Badge>
              <h2 className="mt-5 text-3xl font-bold tracking-tight text-white sm:text-4xl">
                Find creators who understand your brand and audience.
              </h2>
              <p className="mt-5 max-w-xl text-base leading-7 text-slate-300">
                Compare creator portfolios and pricing, send clear requests, and
                organize every campaign from brief to approval.
              </p>
              <ul className="mt-8 grid gap-4 sm:grid-cols-2">
                {businessBenefits.map((benefit) => (
                  <li key={benefit} className="flex gap-3 text-sm text-slate-200">
                    <Check size={18} className="mt-0.5 shrink-0 text-violet-400" />
                    {benefit}
                  </li>
                ))}
              </ul>
              <Button as={Link} to="/register" variant="light" className="mt-8">
                Start a Campaign <ArrowRight size={17} />
              </Button>
            </div>
            <Card className="border-slate-700 bg-slate-900 p-5 shadow-none">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Illustrative campaign preview
                  </p>
                  <p className="mt-1 font-bold text-white">Summer Product Launch</p>
                </div>
                <Badge variant="success">On track</Badge>
              </div>
              <div className="mt-6 grid grid-cols-3 gap-3">
                {[
                  ['12', 'Creators'],
                  ['8', 'Deliverables'],
                  ['72%', 'Approved'],
                ].map(([value, label]) => (
                  <div key={label} className="rounded-xl bg-slate-800 p-3">
                    <p className="text-xl font-bold text-white">{value}</p>
                    <p className="mt-1 text-xs text-slate-400">{label}</p>
                  </div>
                ))}
              </div>
              <div className="mt-5 rounded-xl bg-slate-800 p-4">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium text-slate-300">Overall progress</span>
                  <span className="font-bold text-white">72%</span>
                </div>
                <div className="mt-3 h-2 rounded-full bg-slate-700">
                  <div className="h-2 w-[72%] rounded-full bg-violet-500" />
                </div>
              </div>
            </Card>
          </Reveal>
        </Container>
      </section>

      <section id="creators-section" className="py-20 sm:py-24">
        <Container>
          <Reveal className="grid gap-12 lg:grid-cols-2 lg:items-center">
            <div className="grid grid-cols-2 gap-4">
              <img
                src="/images/creator-camera.jpg"
                alt="Creator filming a campaign"
                className="h-72 w-full rounded-2xl object-cover"
              />
              <img
                src="/images/creator-team.jpg"
                alt="Creative professional working with a team"
                className="mt-10 h-72 w-full rounded-2xl object-cover"
              />
            </div>
            <div>
              <Badge variant="action">For creators</Badge>
              <h2 className="mt-5 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
                Turn your creative work into meaningful opportunities.
              </h2>
              <p className="mt-5 text-base leading-7 text-slate-600">
                Present your work, define services and pricing, and manage each
                collaboration from request to delivery.
              </p>
              <ul className="mt-8 space-y-4">
                {creatorBenefits.map((benefit) => (
                  <li key={benefit} className="flex gap-3 text-sm text-slate-700">
                    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-indigo-100 text-indigo-600">
                      <Check size={14} />
                    </span>
                    {benefit}
                  </li>
                ))}
              </ul>
              <Button as={Link} to="/register" variant="secondary" className="mt-8">
                Create Your Profile <ArrowRight size={17} />
              </Button>
            </div>
          </Reveal>
        </Container>
      </section>

      <section className="border-y border-[var(--color-border)] bg-white py-20 sm:py-24">
        <Container>
          <Reveal>
            <SectionHeading
              eyebrow="Trust by design"
              title="A marketplace built around trust"
              description="Clear scope, visible progress, and responsible workflows make collaboration easier to evaluate."
            />
          </Reveal>
          <StaggerGroup className="mt-12 grid gap-5 md:grid-cols-3">
            {[
              {
                icon: WalletCards,
                title: 'Transparent scope',
                text: 'Budgets, deliverables, and timelines are presented before work begins.',
              },
              {
                icon: ShieldCheck,
                title: 'Reviewable progress',
                text: 'Campaign activity and approvals remain visible to both sides.',
              },
              {
                icon: LockKeyhole,
                title: 'Responsible platform',
                text: 'Verification and moderation workflows support safer partnerships.',
              },
            ].map((item) => (
              <StaggerItem key={item.title}>
                <Card className="p-6">
                  <span className="grid h-11 w-11 place-items-center rounded-xl bg-indigo-50 text-indigo-600">
                    <item.icon size={21} />
                  </span>
                  <h3 className="mt-5 font-bold text-slate-950">{item.title}</h3>
                  <p className="mt-2 text-sm leading-6 text-slate-600">{item.text}</p>
                </Card>
              </StaggerItem>
            ))}
          </StaggerGroup>
        </Container>
      </section>

      <section className="bg-slate-50 py-20 sm:py-24">
        <Container>
          <Reveal>
            <SectionHeading
              eyebrow="What teams say"
              title="Built for real working relationships"
              description="Illustrative feedback shows how a clear process can support both sides of a collaboration."
            />
          </Reveal>
          <StaggerGroup className="mt-12 grid gap-6 lg:grid-cols-3">
            {testimonials.map((testimonial) => (
              <StaggerItem key={testimonial.name}>
                <Card className="p-6">
                  <div className="flex gap-1 text-amber-400" aria-label="5 out of 5 stars">
                    {[0, 1, 2, 3, 4].map((star) => (
                      <Star key={star} size={16} fill="currentColor" />
                    ))}
                  </div>
                  <blockquote className="mt-5 text-base leading-7 text-slate-700">
                    “{testimonial.quote}”
                  </blockquote>
                  <div className="mt-6 flex items-center gap-3">
                    <Avatar name={testimonial.name} />
                    <div>
                      <p className="text-sm font-bold text-slate-900">{testimonial.name}</p>
                      <p className="text-xs text-slate-500">{testimonial.role}</p>
                    </div>
                  </div>
                </Card>
              </StaggerItem>
            ))}
          </StaggerGroup>
          <p className="mt-6 text-center text-xs text-slate-400">
            Testimonials shown as illustrative sample content.
          </p>
        </Container>
      </section>

      <section className="py-20 sm:py-24">
        <Container>
          <Reveal className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr]">
            <SectionHeading
              eyebrow="Frequently asked"
              title="Common questions"
              description="A practical introduction to how Brandora supports creator collaborations."
              align="left"
            />
            <div>
              {faqs.map((faq, index) => (
                <FaqItem
                  key={faq.question}
                  faq={faq}
                  isOpen={openFaq === index}
                  onToggle={() => setOpenFaq(openFaq === index ? -1 : index)}
                />
              ))}
            </div>
          </Reveal>
        </Container>
      </section>

      <section className="pb-20 sm:pb-24">
        <Container>
          <Reveal className="relative overflow-hidden rounded-3xl bg-[var(--color-brand-dark)] px-6 py-14 text-center sm:px-12 sm:py-16">
            <div className="relative mx-auto max-w-2xl">
              <h2 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
                Where brands meet creativity.
              </h2>
              <p className="mt-4 text-base leading-7 text-indigo-100">
                Discover the right creative partner or build the profile that helps
                brands find your work.
              </p>
              <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
                <Button as={Link} to="/creators" variant="light" size="lg" className="w-full sm:w-auto">
                  Discover Creators <ArrowRight size={18} />
                </Button>
                <Button
                  as={Link}
                  to="/register"
                  variant="secondary"
                  size="lg"
                  className="w-full border-white/20 bg-transparent text-white hover:bg-white/10 sm:w-auto"
                >
                  Join as a Creator
                </Button>
              </div>
            </div>
          </Reveal>
        </Container>
      </section>
    </>
  )
}
