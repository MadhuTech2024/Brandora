import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react'

import { normalizeApiErrors } from '../utils/authHelpers'

export function useAdvertiserResource(loader, dependencies = []) {
  const [data, setData] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const loaderRef = useRef(loader)
  const dependencyKey = JSON.stringify(dependencies)
  const updateLoader = useEffectEvent(() => {
    loaderRef.current = loader
  })

  const runLoader = useCallback(async () => {
    setIsLoading(true)
    setError('')
    try {
      const response = await loaderRef.current()
      setData(response)
      return response
    } catch (requestError) {
      setError(normalizeApiErrors(requestError).form)
      return null
    } finally {
      setIsLoading(false)
    }
  }, [])

  const load = useEffectEvent(runLoader)

  useEffect(() => {
    updateLoader()
    // Loading state is intentionally reset before an external request begins.
    // eslint-disable-next-line react/set-state-in-effect
    load()
  }, [dependencyKey])

  return { data, isLoading, error, reload: runLoader, setData }
}
