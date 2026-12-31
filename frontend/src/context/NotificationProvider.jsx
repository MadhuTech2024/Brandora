import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'

import { notificationService } from '../services/notificationService'
import { useAuth } from '../hooks/useAuth'
import { NotificationContext } from './notificationContext'

const supportedRoles = new Set(['CREATOR', 'ADVERTISER'])

export function NotificationProvider({ children }) {
  const { user } = useAuth()
  const accountId = supportedRoles.has(user?.role) ? user.id : null
  const [state, setState] = useState({
    accountId: null,
    unreadCount: 0,
    error: '',
  })
  const accountIdRef = useRef(accountId)
  const requestSequenceRef = useRef(0)
  const requestRef = useRef(null)
  useLayoutEffect(() => {
    accountIdRef.current = accountId
  }, [accountId])

  const refreshUnreadCount = useCallback(async () => {
    if (accountId == null) return 0
    if (requestRef.current?.accountId === accountId) {
      return requestRef.current.promise
    }

    const requestSequence = ++requestSequenceRef.current
    const controller = new AbortController()
    const promise = notificationService
      .getUnreadCount({ signal: controller.signal })
      .then((response) => {
        const unreadCount = Number(response?.unread_count)
        if (!Number.isInteger(unreadCount) || unreadCount < 0) {
          throw new Error('The unread count response was invalid.')
        }
        if (
          requestSequenceRef.current === requestSequence &&
          accountIdRef.current === accountId
        ) {
          setState({ accountId, unreadCount, error: '' })
        }
        return unreadCount
      })
      .catch((error) => {
        if (
          requestSequenceRef.current === requestSequence &&
          accountIdRef.current === accountId &&
          error.name !== 'CanceledError' &&
          error.code !== 'ERR_CANCELED'
        ) {
          setState((current) => ({
            accountId,
            unreadCount: current.accountId === accountId ? current.unreadCount : 0,
            error: 'Unread notifications could not be refreshed.',
          }))
        }
        throw error
      })
      .finally(() => {
        if (requestRef.current?.requestSequence === requestSequence) {
          requestRef.current = null
        }
      })
    requestRef.current = {
      accountId,
      controller,
      promise,
      requestSequence,
    }
    return promise
  }, [accountId])

  useEffect(() => {
    if (accountId == null) {
      requestSequenceRef.current += 1
      requestRef.current?.controller.abort()
      requestRef.current = null
      return undefined
    }

    const poll = () => {
      if (document.visibilityState === 'hidden') return
      refreshUnreadCount().catch(() => {})
    }
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') poll()
    }

    poll()
    const intervalId = window.setInterval(poll, 15000)
    document.addEventListener('visibilitychange', handleVisibilityChange)
    return () => {
      window.clearInterval(intervalId)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      if (requestRef.current?.accountId === accountId) {
        requestSequenceRef.current += 1
        requestRef.current.controller.abort()
        requestRef.current = null
      }
    }
  }, [accountId, refreshUnreadCount])

  const updateUnreadCount = useCallback(
    (value) => {
      requestSequenceRef.current += 1
      requestRef.current?.controller.abort()
      requestRef.current = null
      const parsedCount = Number(value)
      const unreadCount =
        Number.isSafeInteger(parsedCount) && parsedCount >= 0 ? parsedCount : 0
      setState({ accountId, unreadCount, error: '' })
    },
    [accountId],
  )

  const adjustUnreadCount = useCallback(
    (delta) => {
      requestSequenceRef.current += 1
      requestRef.current?.controller.abort()
      requestRef.current = null
      setState((current) => ({
        accountId,
        unreadCount: Math.max(
          0,
          (current.accountId === accountId ? current.unreadCount : 0) + delta,
        ),
        error: '',
      }))
    },
    [accountId],
  )

  const value = useMemo(
    () => ({
      unreadCount: state.accountId === accountId ? state.unreadCount : 0,
      error: state.accountId === accountId ? state.error : '',
      refreshUnreadCount,
      updateUnreadCount,
      adjustUnreadCount,
    }),
    [
      accountId,
      adjustUnreadCount,
      refreshUnreadCount,
      state.accountId,
      state.error,
      state.unreadCount,
      updateUnreadCount,
    ],
  )

  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  )
}
