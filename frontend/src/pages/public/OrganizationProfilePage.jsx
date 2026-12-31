import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'

import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Container } from '../../components/ui/Container'
import { connectionService } from '../../services/connectionService'
import { getApiErrorMessage } from '../../utils/authHelpers'
import { reviewService } from '../../services/reviewService'
import { ReputationSection } from '../../components/reviews/ReputationSection'

export function OrganizationProfilePage() {
  const { organizationId } = useParams()
  const [profile, setProfile] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [reviews, setReviews] = useState(null)
  const [reviewsLoading, setReviewsLoading] = useState(true)
  const [reviewsProfileId, setReviewsProfileId] = useState(null)
  const [reviewsError, setReviewsError] = useState('')
  const [reviewsPage, setReviewsPage] = useState(1)
  const [reviewsRating, setReviewsRating] = useState('')

  useEffect(() => {
    let active = true
    connectionService.getOrganizationProfile(organizationId)
      .then((data) => {
        if (active) setProfile(data)
      })
      .catch((requestError) => {
        if (active) setError(getApiErrorMessage(requestError, 'This organization profile could not be loaded.'))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [organizationId])

  useEffect(() => {
    let active = true
    reviewService.getProfileReviews(organizationId, {
      params: {
        page: reviewsPage,
        rating: reviewsRating || undefined,
      },
    })
      .then((data) => {
      if (active) {
        setReviews(data)
        setReviewsProfileId(organizationId)
        setReviewsError('')
      }
      })
      .catch((requestError) => {
      if (active) {
        setReviewsProfileId(organizationId)
        setReviewsError(getApiErrorMessage(requestError, 'Reviews could not be loaded.'))
      }
      })
      .finally(() => {
        if (active) setReviewsLoading(false)
      })
    return () => {
      active = false
    }
  }, [organizationId, reviewsPage, reviewsRating])

  if (loading) {
    return <main className="min-h-[70vh] py-16"><Container><Card className="mx-auto max-w-3xl p-10 text-center">Loading profile…</Card></Container></main>
  }
  if (error) {
    return <main className="min-h-[70vh] py-16"><Container><Card className="mx-auto max-w-3xl p-10 text-center"><p role="alert" className="text-sm text-[var(--color-danger)]">{error}</p></Card></Container></main>
  }

  return (
    <main className="min-h-[70vh] bg-[var(--color-surface-subtle)] py-16">
      <Container>
        <Card className="mx-auto max-w-3xl p-7 sm:p-10">
          <h1 className="text-3xl font-bold text-[var(--color-ink)]">
            {profile.name}
          </h1>
          {profile.is_private ? (
            <p className="mt-4 text-sm leading-6 text-[var(--color-muted)]">
              This organization profile is private. Private details are available only to approved connections.
            </p>
          ) : (
            <>
              {profile.description && <p className="mt-4 text-sm leading-7 text-[var(--color-muted)]">{profile.description}</p>}
              {profile.industry && <p className="mt-4 text-sm text-[var(--color-muted)]">Industry: {profile.industry}</p>}
              {profile.location && <p className="mt-2 text-sm text-[var(--color-muted)]">Location: {profile.location}</p>}
              {profile.portfolio?.length > 0 && (
                <div className="mt-7">
                  <h2 className="font-bold text-[var(--color-ink)]">Completed campaign work</h2>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    {profile.portfolio.map((item) => (
                      <Card key={item.id} className="p-4">
                        <h3 className="font-semibold text-[var(--color-ink)]">{item.title}</h3>
                        {item.description && <p className="mt-2 text-sm text-[var(--color-muted)]">{item.description}</p>}
                      </Card>
                    ))}
                  </div>
                </div>
              )}
              <ReputationSection
                data={reviewsProfileId === organizationId ? reviews : null}
                loading={reviewsLoading || reviewsProfileId !== organizationId}
                error={reviewsProfileId === organizationId ? reviewsError : ''}
                page={reviewsPage}
                ratingFilter={reviewsRating}
                onPageChange={(page) => {
                  if (page === reviewsPage) return
                  setReviewsLoading(true)
                  setReviewsError('')
                  setReviewsPage(page)
                }}
                onRatingFilterChange={(rating) => {
                  if (rating === reviewsRating) return
                  setReviewsLoading(true)
                  setReviewsError('')
                  setReviewsRating(rating)
                  setReviewsPage(1)
                }}
              />
            </>
          )}
          <Button as={Link} to="/" variant="secondary" className="mt-7">Back home</Button>
        </Card>
      </Container>
    </main>
  )
}
