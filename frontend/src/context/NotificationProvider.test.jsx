import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AuthContext } from './authContext'
import { NotificationProvider } from './NotificationProvider'
import { useNotifications } from '../hooks/useNotifications'

const { getUnreadCount } = vi.hoisted(() => ({
  getUnreadCount: vi.fn(),
}))

vi.mock('../services/notificationService', () => ({
  notificationService: {
    getUnreadCount,
  },
}))

function CountProbe() {
  const { unreadCount, error } = useNotifications()
  return (
    <div>
      <output data-testid="unread-count">{unreadCount}</output>
      {error && <p role="alert">{error}</p>}
    </div>
  )
}

function providerTree(user) {
  return (
    <AuthContext.Provider value={{ user }}>
      <NotificationProvider>
        <CountProbe />
      </NotificationProvider>
    </AuthContext.Provider>
  )
}

describe('NotificationProvider', () => {
  let visibilityDescriptor

  beforeEach(() => {
    vi.useFakeTimers()
    vi.clearAllMocks()
    getUnreadCount.mockResolvedValue({ unread_count: 3 })
    visibilityDescriptor = Object.getOwnPropertyDescriptor(
      document,
      'visibilityState',
    )
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'visible',
    })
  })

  afterEach(() => {
    vi.useRealTimers()
    if (visibilityDescriptor) {
      Object.defineProperty(document, 'visibilityState', visibilityDescriptor)
    } else {
      delete document.visibilityState
    }
  })

  it('polls the unread count every 15 seconds and pauses while hidden', async () => {
    render(providerTree({ id: 1, role: 'CREATOR' }))
    await act(async () => {
      await Promise.resolve()
      await Promise.resolve()
    })
    expect(screen.getByTestId('unread-count')).toHaveTextContent('3')
    expect(getUnreadCount).toHaveBeenCalledTimes(1)

    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'hidden',
    })
    act(() => {
      vi.advanceTimersByTime(30000)
    })
    expect(getUnreadCount).toHaveBeenCalledTimes(1)

    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'visible',
    })
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await act(async () => {
      await Promise.resolve()
      await Promise.resolve()
    })
    expect(getUnreadCount).toHaveBeenCalledTimes(2)
  })

  it('does not overlap unread-count requests', async () => {
    let resolveRequest
    getUnreadCount.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveRequest = resolve
        }),
    )
    render(providerTree({ id: 2, role: 'ADVERTISER' }))

    act(() => {
      vi.advanceTimersByTime(45000)
    })
    expect(getUnreadCount).toHaveBeenCalledTimes(1)

    await act(async () => {
      resolveRequest({ unread_count: 4 })
      await Promise.resolve()
      await Promise.resolve()
    })
    act(() => {
      vi.advanceTimersByTime(15000)
    })
    expect(getUnreadCount).toHaveBeenCalledTimes(2)
  })

  it('cleans up polling and ignores responses from the previous account', async () => {
    let resolveFirst
    let resolveSecond
    getUnreadCount
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveFirst = resolve
          }),
      )
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveSecond = resolve
          }),
      )
    const { rerender, unmount } = render(
      providerTree({ id: 10, role: 'CREATOR' }),
    )
    rerender(providerTree({ id: 11, role: 'CREATOR' }))

    expect(getUnreadCount).toHaveBeenCalledTimes(2)
    await act(async () => {
      resolveSecond({ unread_count: 7 })
      await Promise.resolve()
      await Promise.resolve()
    })
    expect(screen.getByTestId('unread-count')).toHaveTextContent('7')

    await act(async () => {
      resolveFirst({ unread_count: 99 })
      await Promise.resolve()
      await Promise.resolve()
    })
    expect(screen.getByTestId('unread-count')).toHaveTextContent('7')

    unmount()
    act(() => {
      vi.advanceTimersByTime(30000)
    })
    expect(getUnreadCount).toHaveBeenCalledTimes(2)
  })
})
