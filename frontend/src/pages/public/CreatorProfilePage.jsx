import { LockKeyhole } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'

import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Container } from '../../components/ui/Container'
import { useAuth } from '../../hooks/useAuth'
import { connectionService } from '../../services/connectionService'
import { getApiErrorMessage } from '../../utils/authHelpers'
import { reviewService } from '../../services/reviewService'
import { ReputationSection } from '../../components/reviews/ReputationSection'

export function CreatorProfilePage() {
  const { creatorId } = useParams()
  const { user } = useAuth()
  const advertiserPath = `/advertiser/discover/${encodeURIComponent(creatorId)}`
  const [profile, setProfile] = useState(null)
  const [status, setStatus] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [requesting, setRequesting] = useState(false)
  const [reviews, setReviews] = useState(null)
  const [reviewsLoading, setReviewsLoading] = useState(true)
  const [reviewsProfileId, setReviewsProfileId] = useState(null)
  const [reviewsError, setReviewsError] = useState('')
  const [reviewsPage, setReviewsPage] = useState(1)
  const [reviewsRating, setReviewsRating] = useState('')

  useEffect(() => {
    let active = true
    Promise.all([
      connectionService.getCreatorProfile(creatorId),
      user ? connectionService.getStatus(creatorId) : Promise.resolve(null),
    ])
      .then(([profileData, statusData]) => {
        if (!active) return
        setProfile(profileData)
        setStatus(statusData)
      })
      .catch((requestError) => {
        if (active) setError(getApiErrorMessage(requestError, 'This profile could not be loaded.'))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [creatorId, user])

  useEffect(() => {
    let active = true
    reviewService.getProfileReviews(creatorId, {
      params: {
        page: reviewsPage,
        rating: reviewsRating || undefined,
      },
    })
      .then((data) => {
      if (active) {
        setReviews(data)
        setReviewsProfileId(creatorId)
        setReviewsError('')
      }
      })
      .catch((requestError) => {
      if (active) {
        setReviewsProfileId(creatorId)
        setReviewsError(getApiErrorMessage(requestError, 'Reviews could not be loaded.'))
      }
      })
      .finally(() => {
        if (active) setReviewsLoading(false)
      })
    return () => {
      active = false
    }
  }, [creatorId, reviewsPage, reviewsRating])

  const sendRequest = async () => {
    setRequesting(true)
    setError('')
    try {
      await connectionService.sendRequest(creatorId)
      setStatus({ status: 'PENDING', connected: false, can_view_profile: false })
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'The connection request could not be sent.'))
    } finally {
      setRequesting(false)
    }
  }

  if (user?.role === 'ADVERTISER') {
    return <Navigate to={advertiserPath} replace />
  }


  if (loading) {
    return <main className="min-h-[70vh] bg-[var(--color-surface-subtle)] py-16"><Container><Card className="mx-auto max-w-2xl p-10 text-center"><p className="text-sm text-[var(--color-muted)]">Loading profile…</p></Card></Container></main>
  }

  if (error) {
    return <main className="min-h-[70vh] bg-[var(--color-surface-subtle)] py-16"><Container><Card className="mx-auto max-w-2xl p-10 text-center"><p role="alert" className="text-sm text-[var(--color-danger)]">{error}</p></Card></Container></main>
  }

  if (profile?.is_private) {
    return (
      <main className="min-h-[70vh] bg-[var(--color-surface-subtle)] py-16">
        <Container>
          <Card className="mx-auto max-w-2xl p-7 text-center sm:p-10">
            <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-[var(--color-action-soft)] text-[var(--color-action)]">
              <LockKeyhole size={21} />
            </span>
            <h1 className="mt-5 text-3xl font-bold text-[var(--color-ink)]">
              {profile.display_name || 'Private creator profile'}
            </h1>
            <p className="mt-3 text-sm leading-6 text-[var(--color-muted)]">
              This profile is private. Private biography and portfolio information are not available.
            </p>
            {error && <p role="alert" className="mt-4 text-sm text-[var(--color-danger)]">{error}</p>}
            {user?.role === 'ADVERTISER' && (
              <Button className="mt-6" onClick={sendRequest} disabled={requesting || status?.status === 'PENDING' || status?.connected}>
                {status?.connected ? 'Connected' : status?.status === 'PENDING' ? 'Request pending' : 'Request connection'}
              </Button>
            )}
          </Card>
        </Container>
      </main>
    )
  }

  return (
    <main className="min-h-[70vh] bg-[var(--color-surface-subtle)] py-16">
      <Container>
        <Card className="mx-auto max-w-3xl p-7 sm:p-10">
          <h1 className="text-3xl font-bold text-[var(--color-ink)]">
            {profile.display_name}
          </h1>
          {profile.biography && (
            <p className="mt-4 text-sm leading-7 text-[var(--color-muted)]">
              {profile.biography}
            </p>
          )}
          {profile.portfolio?.length > 0 && (
            <div className="mt-7">
              <h2 className="font-bold text-[var(--color-ink)]">Portfolio</h2>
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
            data={reviewsProfileId === creatorId ? reviews : null}
            loading={reviewsLoading || reviewsProfileId !== creatorId}
            error={reviewsProfileId === creatorId ? reviewsError : ''}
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
          <Button as={Link} to="/creators" variant="secondary" className="mt-7">
            Back to creator discovery
          </Button>
        </Card>
      </Container>
    </main>
  )
}
