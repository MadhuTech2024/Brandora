import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react'

import { normalizeApiErrors } from '../utils/authHelpers'

export function useAdvertiserResource(loader, dependencies = []) {
  const [data, setData] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const loaderRef = useRef(loader)
  const requestIdRef = useRef(0)
  const controllerRef = useRef(null)
  const dependencyKey = JSON.stringify(dependencies)
  const updateLoader = useEffectEvent(() => {
    loaderRef.current = loader
  })

  const runLoader = useCallback(async () => {
    const requestId = ++requestIdRef.current
    controllerRef.current?.abort()
    const controller = new AbortController()
    controllerRef.current = controller
    setIsLoading(true)
    setError('')
    try {
      const response = await loaderRef.current(controller.signal)
      if (requestId === requestIdRef.current) setData(response)
      return response
    } catch (requestError) {
      if (!controller.signal.aborted && requestId === requestIdRef.current) {
        setError(normalizeApiErrors(requestError).form)
      }
      return null
    } finally {
      if (requestId === requestIdRef.current) setIsLoading(false)
    }
  }, [])

  const load = useEffectEvent(runLoader)

  useEffect(() => {
    updateLoader()
    // Loading state is intentionally reset before an external request begins.
    // eslint-disable-next-line react/set-state-in-effect
    load()
    return () => {
      requestIdRef.current += 1
      controllerRef.current?.abort()
    }
  }, [dependencyKey])

  return { data, isLoading, error, reload: runLoader, setData }
}
