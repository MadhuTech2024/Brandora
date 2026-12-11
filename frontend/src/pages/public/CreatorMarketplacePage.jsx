import { AnimatePresence, motion } from 'motion/react'
import { Search, SlidersHorizontal, Users } from 'lucide-react'
import { useMemo, useState } from 'react'

import { CreatorCard } from '../../components/marketplace/CreatorCard'
import { FilterDrawer } from '../../components/marketplace/FilterDrawer'
import { FilterPanel } from '../../components/marketplace/FilterPanel'
import { Button } from '../../components/ui/Button'
import { Container } from '../../components/ui/Container'
import { EmptyState } from '../../components/ui/EmptyState'
import { Select } from '../../components/ui/Select'
import {
  audienceRanges,
  budgetRanges,
  creators,
} from '../../data/creators'

const initialFilters = {
  category: 'All categories',
  platform: 'all',
  audience: 'all',
  budget: 'all',
}

function getRange(ranges, value) {
  return ranges.find((range) => range.value === value)
}

export function CreatorMarketplacePage() {
  const [query, setQuery] = useState('')
  const [filters, setFilters] = useState(initialFilters)
  const [sort, setSort] = useState('relevance')
  const [drawerOpen, setDrawerOpen] = useState(false)

  const activeFilters = useMemo(() => {
    const items = []
    if (filters.category !== 'All categories') {
      items.push({ key: 'category', label: filters.category })
    }
    if (filters.platform !== 'all') {
      items.push({ key: 'platform', label: filters.platform })
    }
    if (filters.audience !== 'all') {
      items.push({ key: 'audience', label: getRange(audienceRanges, filters.audience).label })
    }
    if (filters.budget !== 'all') {
      items.push({ key: 'budget', label: getRange(budgetRanges, filters.budget).label })
    }
    return items
  }, [filters])

  const filteredCreators = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase()
    const audienceRange = getRange(audienceRanges, filters.audience)
    const budgetRange = getRange(budgetRanges, filters.budget)

    const result = creators.filter((creator) => {
      const matchesQuery =
        !normalizedQuery ||
        creator.name.toLowerCase().includes(normalizedQuery) ||
        creator.category.toLowerCase().includes(normalizedQuery) ||
        creator.bio.toLowerCase().includes(normalizedQuery)
      const matchesCategory =
        filters.category === 'All categories' || creator.category === filters.category
      const matchesPlatform =
        filters.platform === 'all' || creator.platforms.includes(filters.platform)
      const matchesAudience =
        filters.audience === 'all' ||
        (creator.audience >= audienceRange.min && creator.audience <= audienceRange.max)
      const matchesBudget =
        filters.budget === 'all' ||
        (creator.startingPrice >= budgetRange.min && creator.startingPrice <= budgetRange.max)

      return matchesQuery && matchesCategory && matchesPlatform && matchesAudience && matchesBudget
    })

    return [...result].sort((first, second) => {
      if (sort === 'price-low') return first.startingPrice - second.startingPrice
      if (sort === 'price-high') return second.startingPrice - first.startingPrice
      if (sort === 'audience') return second.audience - first.audience
      return second.engagement - first.engagement
    })
  }, [filters, query, sort])

  const resetFilters = () => {
    setFilters(initialFilters)
    setQuery('')
  }

  const removeFilter = (key) => {
    setFilters((current) => ({ ...current, [key]: initialFilters[key] }))
  }

  return (
    <main className="min-h-[70vh] bg-[var(--color-surface-subtle)] py-10 sm:py-14">
      <Container>
        <div className="max-w-3xl">
          <p className="text-sm font-semibold text-[var(--color-action)]">Creator marketplace</p>
          <h1 className="mt-3 text-4xl font-bold tracking-tight text-[var(--color-ink)] sm:text-5xl">
            Find the right creative partner
          </h1>
          <p className="mt-4 text-base leading-7 text-[var(--color-muted)] sm:text-lg">
            Compare creator expertise, audience, platform, and pricing before you start a
            collaboration.
          </p>
        </div>

        <div className="mt-8 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-white p-4 shadow-[var(--shadow-card)] sm:p-5">
          <div className="flex flex-col gap-3 lg:flex-row">
            <div className="relative flex-1">
              <Search
                size={18}
                className="pointer-events-none absolute left-3.5 top-3 text-[var(--color-subtle)]"
              />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search by name, category, or expertise"
                aria-label="Search creators"
                className="h-11 w-full rounded-[var(--radius-md)] border border-[var(--color-border)] bg-white pl-10 pr-3 text-sm text-[var(--color-ink)] placeholder:text-[var(--color-subtle)] focus:border-[var(--color-action)] focus:outline-none focus:ring-3 focus:ring-[rgba(52,120,200,0.12)]"
              />
            </div>
            <Select
              id="sort-creators"
              label="Sort"
              className="lg:w-52"
              value={sort}
              onChange={(event) => setSort(event.target.value)}
            >
              <option value="relevance">Recommended</option>
              <option value="price-low">Price: low to high</option>
              <option value="price-high">Price: high to low</option>
              <option value="audience">Largest audience</option>
            </Select>
            <Button
              variant="secondary"
              className="lg:hidden"
              onClick={() => setDrawerOpen(true)}
            >
              <SlidersHorizontal size={17} /> Filters
            </Button>
          </div>

          <div className="mt-5 hidden border-t border-[var(--color-border)] pt-5 lg:block">
            <FilterPanel
              filters={filters}
              onChange={setFilters}
              onReset={resetFilters}
              hasFilters={activeFilters.length > 0 || Boolean(query)}
              idPrefix="desktop"
            />
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-[var(--color-ink)]">
              {filteredCreators.length} {filteredCreators.length === 1 ? 'creator' : 'creators'}
            </p>
            <p className="mt-1 text-xs text-[var(--color-muted)]">
              Sample profiles for demonstration
            </p>
          </div>
          {activeFilters.length > 0 && (
            <div className="flex flex-wrap gap-2" aria-label="Active filters">
              <AnimatePresence initial={false}>
                {activeFilters.map((filter) => (
                  <motion.button
                    layout
                    key={filter.key}
                    type="button"
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.96 }}
                    onClick={() => removeFilter(filter.key)}
                    className="rounded-full border border-[#BDD7F6] bg-[var(--color-action-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--color-action-dark)]"
                    aria-label={`Remove ${filter.label} filter`}
                  >
                    {filter.label} ×
                  </motion.button>
                ))}
              </AnimatePresence>
            </div>
          )}
        </div>

        {filteredCreators.length > 0 ? (
          <motion.div layout className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            <AnimatePresence mode="popLayout">
              {filteredCreators.map((creator) => (
                <CreatorCard key={creator.id} creator={creator} />
              ))}
            </AnimatePresence>
          </motion.div>
        ) : (
          <div className="mt-6">
            <EmptyState
              icon={Users}
              title="No creators match these filters"
              description="Try removing a filter or broadening your search to see more sample profiles."
              action={<Button onClick={resetFilters}>Clear all filters</Button>}
            />
          </div>
        )}
      </Container>

      <FilterDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        filters={filters}
        onChange={setFilters}
        onReset={resetFilters}
        hasFilters={activeFilters.length > 0 || Boolean(query)}
      />
    </main>
  )
}
