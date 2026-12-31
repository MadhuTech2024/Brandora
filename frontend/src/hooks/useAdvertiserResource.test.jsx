import { act, renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { useAdvertiserResource } from './useAdvertiserResource'

function deferred() {
  let resolve
  const promise = new Promise((complete) => {
    resolve = complete
  })
  return { promise, resolve }
}

describe('useAdvertiserResource', () => {
  it('aborts stale requests and ignores responses from prior dependencies', async () => {
    const first = deferred()
    const second = deferred()
    const loader = vi.fn((signal, query) => {
      if (query === 'first') return first.promise
      return second.promise
    })
    const { result, rerender } = renderHook(
      ({ query }) =>
        useAdvertiserResource((signal) => loader(signal, query), [query]),
      { initialProps: { query: 'first' } },
    )

    await waitFor(() => expect(loader).toHaveBeenCalledTimes(1))
    const firstSignal = loader.mock.calls[0][0]
    rerender({ query: 'second' })
    await waitFor(() => expect(loader).toHaveBeenCalledTimes(2))
    expect(firstSignal.aborted).toBe(true)

    await act(async () => second.resolve({ value: 'new response' }))
    await act(async () => first.resolve({ value: 'stale response' }))

    expect(result.current.data).toEqual({ value: 'new response' })
    expect(result.current.isLoading).toBe(false)
  })
})
