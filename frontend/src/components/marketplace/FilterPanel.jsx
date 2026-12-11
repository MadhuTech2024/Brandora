import { RotateCcw } from 'lucide-react'

import { audienceRanges, budgetRanges, creatorCategories, creatorPlatforms } from '../../data/creators'
import { Button } from '../ui/Button'
import { Select } from '../ui/Select'

export function FilterPanel({
  filters,
  onChange,
  onReset,
  hasFilters,
  idPrefix = 'desktop',
}) {
  const update = (field, value) => onChange({ ...filters, [field]: value })

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Select
        id={`${idPrefix}-category-filter`}
        label="Category"
        value={filters.category}
        onChange={(event) => update('category', event.target.value)}
      >
        {creatorCategories.map((category) => (
          <option key={category} value={category}>
            {category}
          </option>
        ))}
      </Select>
      <Select
        id={`${idPrefix}-platform-filter`}
        label="Platform"
        value={filters.platform}
        onChange={(event) => update('platform', event.target.value)}
      >
        <option value="all">All platforms</option>
        {creatorPlatforms.map((platform) => (
          <option key={platform} value={platform}>
            {platform}
          </option>
        ))}
      </Select>
      <Select
        id={`${idPrefix}-audience-filter`}
        label="Audience size"
        value={filters.audience}
        onChange={(event) => update('audience', event.target.value)}
      >
        {audienceRanges.map((range) => (
          <option key={range.value} value={range.value}>
            {range.label}
          </option>
        ))}
      </Select>
      <Select
        id={`${idPrefix}-budget-filter`}
        label="Starting budget"
        value={filters.budget}
        onChange={(event) => update('budget', event.target.value)}
      >
        {budgetRanges.map((range) => (
          <option key={range.value} value={range.value}>
            {range.label}
          </option>
        ))}
      </Select>
      {hasFilters && (
        <div className="sm:col-span-2 lg:col-span-4">
          <Button variant="ghost" size="sm" onClick={onReset}>
            <RotateCcw size={15} /> Reset filters
          </Button>
        </div>
      )}
    </div>
  )
}
