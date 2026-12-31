import { useState } from 'react'
import { Building2, Search } from 'lucide-react'
import { Link } from 'react-router-dom'

import { CreatorErrorPanel } from '../../components/creator/CreatorErrorPanel'
import { CreatorLoadingPanel } from '../../components/creator/CreatorLoadingPanel'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { PaginationControls } from '../../components/ui/PaginationControls'
import { useCreatorResource } from '../../hooks/useCreatorResource'
import { creatorService } from '../../services/creatorService'
import { connectionService } from '../../services/connectionService'
import { getApiErrorMessage } from '../../utils/authHelpers'

export function CreatorDiscoveryPage() {
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [industry, setIndustry] = useState('')
  const [category, setCategory] = useState('')
  const [location, setLocation] = useState('')
  const [actionId, setActionId] = useState(null)
  const [actionError, setActionError] = useState('')
  const resource = useCreatorResource(
    (signal) => creatorService.getOrganizations({
      page,
      search: search || undefined,
      industry: industry || undefined,
      category: category || undefined,
      location: location || undefined,
    }, { signal }),
    [page, search, industry, category, location],
  )
  const organizations = creatorService.listData({ data: resource.data })

  const reset = () => {
    setSearch('')
    setIndustry('')
    setCategory('')
    setLocation('')
    setPage(1)
  }

  const sendRequest = async (organization) => {
    setActionId(organization.id)
    setActionError('')
    try {
      await connectionService.sendRequest(organization.id)
      await resource.reload()
    } catch (error) {
      setActionError(getApiErrorMessage(error, 'The connection request could not be sent.'))
    } finally {
      setActionId(null)
    }
  }

  const cancelRequest = async (organization) => {
    setActionId(organization.id)
    setActionError('')
    try {
      await connectionService.cancelRequest(organization.connection_status.id)
      await resource.reload()
    } catch (error) {
      setActionError(getApiErrorMessage(error, 'The request could not be cancelled.'))
    } finally {
      setActionId(null)
    }
  }

  if (resource.error) {
    return <CreatorErrorPanel message={resource.error} onRetry={resource.reload} />
  }
  if (resource.isLoading) return <CreatorLoadingPanel rows={4} />

  return (
    <div className="mx-auto max-w-6xl">
      <div>
        <p className="text-sm font-semibold text-[var(--color-accent)]">Organization discovery</p>
        <h2 className="mt-2 text-3xl font-bold text-[var(--color-ink)]">Find organizations</h2>
      </div>
      <Card className="mt-7 p-4 sm:p-5">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <div className="relative">
            <Search size={18} className="pointer-events-none absolute left-3.5 top-3 text-[var(--color-subtle)]" />
            <input
              value={search}
              onChange={(event) => { setSearch(event.target.value); setPage(1) }}
              aria-label="Search organizations"
              placeholder="Organization name"
              className="h-11 w-full rounded-[var(--radius-md)] border border-[var(--color-border)] pl-10 pr-3 text-sm"
            />
          </div>
          <input value={industry} onChange={(event) => { setIndustry(event.target.value); setPage(1) }} aria-label="Filter by industry" placeholder="Industry" className="h-11 rounded-[var(--radius-md)] border border-[var(--color-border)] px-3 text-sm" />
          <input value={category} onChange={(event) => { setCategory(event.target.value); setPage(1) }} aria-label="Filter by category" placeholder="Category" className="h-11 rounded-[var(--radius-md)] border border-[var(--color-border)] px-3 text-sm" />
          <input value={location} onChange={(event) => { setLocation(event.target.value); setPage(1) }} aria-label="Filter by location" placeholder="Location" className="h-11 rounded-[var(--radius-md)] border border-[var(--color-border)] px-3 text-sm" />
        </div>
        {(search || industry || category || location) && (
          <Button type="button" variant="ghost" className="mt-3" onClick={reset}>Clear filters</Button>
        )}
      </Card>

      {actionError && <p role="alert" className="mt-5 text-sm text-[var(--color-danger)]">{actionError}</p>}
      {organizations.length ? (
        <div className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {organizations.map((organization) => (
            <Card key={organization.id} className="p-5">
              <div className="flex items-start gap-3">
                {organization.logo ? (
                  <img src={organization.logo} alt="" className="h-12 w-12 rounded-[var(--radius-md)] object-cover" />
                ) : (
                  <span className="grid h-12 w-12 place-items-center rounded-[var(--radius-md)] bg-[var(--color-accent-soft)] text-[var(--color-accent)]"><Building2 size={20} /></span>
                )}
                <div>
                  <h3 className="font-bold text-[var(--color-ink)]">{organization.name}</h3>
                  <p className="mt-1 text-xs text-[var(--color-muted)]">{organization.industry || 'Industry not provided'} · {organization.location || 'Location not provided'}</p>
                </div>
              </div>
              {organization.description && <p className="mt-4 line-clamp-3 text-sm leading-6 text-[var(--color-muted)]">{organization.description}</p>}
              <p className="mt-3 text-xs text-[var(--color-muted)]">{organization.published_campaign_count} published campaigns</p>
              {organization.connection_status?.connected ? (
                <p className="mt-5 text-sm font-semibold text-[var(--color-success)]">Connected</p>
              ) : organization.connection_status?.status === 'PENDING' ? (
                organization.connection_status.direction === 'OUTGOING' ? (
                  <Button variant="secondary" className="mt-5 w-full" disabled={actionId === organization.id} onClick={() => cancelRequest(organization)}>
                    Cancel request
                  </Button>
                ) : (
                  <Button as={Link} to="/creator/settings" variant="secondary" className="mt-5 w-full">
                    Request received
                  </Button>
                )
              ) : (
                <Button variant="secondary" className="mt-5 w-full" disabled={actionId === organization.id} onClick={() => sendRequest(organization)}>
                  {actionId === organization.id ? 'Sending…' : 'Send connection request'}
                </Button>
              )}
              <Button as={Link} to={`/organizations/${organization.id}`} variant="ghost" className="mt-2 w-full">View profile</Button>
            </Card>
          ))}
        </div>
      ) : (
        <div className="mt-6 rounded-[var(--radius-lg)] border border-dashed border-[var(--color-border)] bg-white p-10 text-center">
          <h3 className="font-bold text-[var(--color-ink)]">No organizations found</h3>
          <p className="mt-2 text-sm text-[var(--color-muted)]">Try clearing filters or broadening your search.</p>
        </div>
      )}
      <PaginationControls data={resource.data} page={page} onPageChange={setPage} />
    </div>
  )
}
