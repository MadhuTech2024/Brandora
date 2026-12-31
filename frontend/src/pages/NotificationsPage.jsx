import {
  Bell,
  BriefcaseBusiness,
  FileText,
  MessageCircle,
  RefreshCw,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { PaginationControls } from '../components/ui/PaginationControls'
import { useAuth } from '../hooks/useAuth'
import { useNotifications } from '../hooks/useNotifications'
import { notificationService } from '../services/notificationService'
import { getNotificationPath } from '../utils/notificationNavigation'
import { getApiErrorMessage } from '../utils/authHelpers'

const PAGE_SIZE = 20

function formatRelativeTime(value) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Time unavailable'
  const seconds = Math.round((date.getTime() - Date.now()) / 1000)
  const units = [
    ['year', 31536000],
    ['month', 2592000],
    ['day', 86400],
    ['hour', 3600],
    ['minute', 60],
  ]
  const formatter = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' })
  for (const [unit, secondsPerUnit] of units) {
    if (Math.abs(seconds) >= secondsPerUnit) {
      return formatter.format(Math.round(seconds / secondsPerUnit), unit)
    }
  }
  return formatter.format(seconds, 'second')
}

function NotificationIcon({ eventType }) {
  const Icon =
    eventType === 'MESSAGE_RECEIVED'
      ? MessageCircle
      : eventType.startsWith('COLLABORATION_')
        ? BriefcaseBusiness
        : eventType.startsWith('APPLICATION_')
          ? FileText
          : Bell
  return (
    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[var(--color-action-soft)] text-[var(--color-action)]">
      <Icon aria-hidden="true" size={19} />
    </span>
  )
}

function NotificationSkeleton() {
  return (
    <div aria-label="Loading notifications" className="space-y-3" role="status">
      {[0, 1, 2].map((item) => (
        <div
          key={item}
          className="h-28 animate-pulse rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-white"
        />
      ))}
    </div>
  )
}

export function NotificationsPage() {
  const { user } = useAuth()
  const {
    unreadCount,
    adjustUnreadCount,
    updateUnreadCount,
    error: unreadCountError,
    refreshUnreadCount,
  } = useNotifications()
  const [filter, setFilter] = useState('all')
  const [page, setPage] = useState(1)
  const [reloadVersion, setReloadVersion] = useState(0)
  const [pageState, setPageState] = useState({
    key: '',
    data: null,
    loading: false,
    error: '',
  })
  const [actionError, setActionError] = useState('')
  const [pendingId, setPendingId] = useState(null)
  const [markingAll, setMarkingAll] = useState(false)
  const accountId = user?.id ?? null
  const requestKey = `${accountId}:${filter}:${page}:${unreadCount}:${reloadVersion}`
  const isCurrentRequest = pageState.key === requestKey
  const data = isCurrentRequest ? pageState.data : null
  const isLoading = !isCurrentRequest || pageState.loading
  const hasVisibleUnread = Boolean(
    unreadCount || data?.results?.some((notification) => !notification.read_at),
  )
  const loadNotifications = useCallback(
    async (signal) => {
      const response = await notificationService.getNotifications(
        { status: filter, page, limit: PAGE_SIZE },
        { signal },
      )
      return response
    },
    [filter, page],
  )

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    loadNotifications(controller.signal)
      .then((response) => {
        if (active) {
          setPageState({
            key: requestKey,
            data: response,
            loading: false,
            error: '',
          })
        }
      })
      .catch((error) => {
        if (active && error.name !== 'CanceledError' && error.code !== 'ERR_CANCELED') {
          setPageState({
            key: requestKey,
            data: null,
            loading: false,
            error: getApiErrorMessage(error, 'Notifications could not be loaded.'),
          })
        }
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [loadNotifications, requestKey])

  const markRead = async (notification) => {
    if (pendingId !== null) return
    setPendingId(notification.id)
    setActionError('')
    try {
      await notificationService.markRead(notification.id)
      if (!notification.read_at) adjustUnreadCount(-1)
      setReloadVersion((current) => current + 1)
    } catch (error) {
      setActionError(getApiErrorMessage(error, 'This notification could not be updated.'))
    } finally {
      setPendingId(null)
    }
  }

  const markAllRead = async () => {
    if (markingAll || !hasVisibleUnread) return
    setMarkingAll(true)
    setActionError('')
    try {
      await notificationService.markAllRead()
      updateUnreadCount(0)
      setReloadVersion((current) => current + 1)
    } catch (error) {
      setActionError(getApiErrorMessage(error, 'Notifications could not be updated.'))
    } finally {
      setMarkingAll(false)
    }
  }

  const retry = () => setReloadVersion((current) => current + 1)
  const retryUnreadCount = () => refreshUnreadCount().catch(() => {})

  return (
    <section className="mx-auto max-w-5xl" aria-labelledby="notifications-title">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-[var(--color-action)]">
            Your updates
          </p>
          <h2
            id="notifications-title"
            className="mt-1 text-3xl font-bold text-[var(--color-ink)]"
          >
            Notifications
          </h2>
          <p className="mt-2 text-sm text-[var(--color-muted)]" role="status">
            {unreadCount} unread {unreadCount === 1 ? 'notification' : 'notifications'}
          </p>
        </div>
        <Button
          variant="secondary"
          onClick={markAllRead}
          disabled={markingAll || !hasVisibleUnread}
          className="w-full sm:w-auto"
        >
          {markingAll ? 'Marking...' : 'Mark all as read'}
        </Button>
      </div>

      <div className="mt-6 flex gap-2 border-b border-[var(--color-border)]">
        {[
          ['all', 'All'],
          ['unread', 'Unread'],
        ].map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={filter === value}
            onClick={() => {
              setFilter(value)
              setPage(1)
            }}
            className={`min-h-11 border-b-2 px-4 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-action)] ${
              filter === value
                ? 'border-[var(--color-action)] text-[var(--color-action)]'
                : 'border-transparent text-[var(--color-muted)] hover:text-[var(--color-ink)]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {actionError && (
        <p role="alert" className="mt-4 text-sm text-[var(--color-danger)]">
          {actionError}
        </p>
      )}
      {unreadCountError && (
        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
          <p role="alert" className="text-sm text-[var(--color-danger)]">
            {unreadCountError}
          </p>
          <Button
            variant="ghost"
            size="sm"
            onClick={retryUnreadCount}
            className="w-full sm:w-auto"
          >
            Retry unread count
          </Button>
        </div>
      )}

      <div className="mt-5 space-y-3">
        {isLoading ? (
          <NotificationSkeleton />
        ) : pageState.error ? (
          <Card className="p-6">
            <p role="alert" className="text-sm text-[var(--color-danger)]">
              {pageState.error}
            </p>
            <Button className="mt-4" variant="secondary" onClick={retry}>
              <RefreshCw aria-hidden="true" size={16} />
              Retry
            </Button>
          </Card>
        ) : data?.results?.length ? (
          data.results.map((notification) => {
            const path = getNotificationPath(notification, user?.role)
            return (
              <Card
                key={notification.id}
                className={`flex flex-col gap-4 p-4 sm:flex-row sm:items-start sm:p-5 ${
                  notification.read_at ? '' : 'border-l-4 border-l-[var(--color-action)]'
                }`}
              >
                <NotificationIcon eventType={notification.event_type} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-bold text-[var(--color-ink)]">
                      {notification.title}
                    </h3>
                    {!notification.read_at && (
                      <span className="rounded-full bg-[var(--color-action-soft)] px-2 py-0.5 text-xs font-semibold text-[var(--color-action)]">
                        Unread
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-sm leading-6 text-[var(--color-muted)]">
                    {notification.description}
                  </p>
                  <time
                    className="mt-2 block text-xs text-[var(--color-muted)]"
                    dateTime={notification.created_at}
                  >
                    {formatRelativeTime(notification.created_at)}
                  </time>
                </div>
                <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                  {path ? (
                    <Link
                      className="inline-flex min-h-11 items-center justify-center rounded-[var(--radius-md)] px-3 text-sm font-semibold text-[var(--color-action)] hover:bg-[var(--color-action-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-action)]"
                      to={path}
                      aria-label={`Open ${notification.title}`}
                    >
                      View
                    </Link>
                  ) : (
                    <span className="px-3 text-xs text-[var(--color-muted)]">
                      No destination available
                    </span>
                  )}
                  {!notification.read_at && (
                    <Button
                      variant="secondary"
                      size="sm"
                      className="min-h-11 sm:min-h-9"
                      onClick={() => markRead(notification)}
                      disabled={pendingId !== null || markingAll}
                    >
                      {pendingId === notification.id ? 'Saving…' : 'Mark as read'}
                    </Button>
                  )}
                </div>
              </Card>
            )
          })
        ) : (
          <Card className="px-5 py-12 text-center">
            <Bell
              aria-hidden="true"
              className="mx-auto text-[var(--color-muted)]"
              size={28}
            />
            <h3 className="mt-3 font-bold text-[var(--color-ink)]">
              {filter === 'unread' ? "You're all caught up" : 'No notifications yet'}
            </h3>
            <p className="mt-1 text-sm text-[var(--color-muted)]">
              {filter === 'unread'
                ? 'Unread updates will appear here.'
                : 'Updates about applications, collaborations, and messages will appear here.'}
            </p>
          </Card>
        )}
      </div>

      {!isLoading && !pageState.error && (
        <PaginationControls
          data={data}
          page={page}
          onPageChange={setPage}
          isLoading={isLoading}
        />
      )}
    </section>
  )
}
