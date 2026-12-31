import { useCallback, useEffect, useMemo, useState } from 'react'

import { authService } from '../services/authService'
import { authTokenStore } from '../services/authTokenStore'
import { hasValidRole, normalizeApiErrors, normalizeRole } from '../utils/authHelpers'
import { AuthContext } from './authContext'

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [sessionError, setSessionError] = useState('')

  const clearSession = useCallback(() => {
    authTokenStore.clear()
    setUser(null)
    setSessionError('')
  }, [])

  const refreshSession = useCallback(async () => {
    try {
      const response = await authService.refreshSession()
      setSessionError('')
      if (!response?.user || !hasValidRole(response.user.role)) {
        clearSession()
        return null
      }
      setUser(response.user)
      return response.user
    } catch (error) {
      if (error?.response?.status === 401) {
        clearSession()
        return null
      }
      setSessionError(normalizeApiErrors(error).form)
      return null
    }
  }, [clearSession])

  const retrySession = useCallback(async () => {
    setIsLoading(true)
    setSessionError('')
    try {
      return await refreshSession()
    } finally {
      setIsLoading(false)
    }
  }, [refreshSession])

  useEffect(() => {
    let active = true
    async function restoreSession() {
      try {
        await refreshSession()
      } finally {
        if (active) setIsLoading(false)
      }
    }

    restoreSession()
    const handleExpired = () => clearSession()
    const handleUnavailable = () => {
      setSessionError('We could not verify your session. Check your connection and try again.')
    }
    window.addEventListener('adconnect:session-expired', handleExpired)
    window.addEventListener('adconnect:session-unavailable', handleUnavailable)

    return () => {
      active = false
      window.removeEventListener('adconnect:session-expired', handleExpired)
      window.removeEventListener('adconnect:session-unavailable', handleUnavailable)
    }
  }, [clearSession, refreshSession])

  const login = useCallback(async (credentials) => {
    const response = await authService.login(credentials)
    setSessionError('')
    setUser(response.user)
    return response.user
  }, [])

  const register = useCallback(async (details) => {
    const response = await authService.register(details)
    setSessionError('')
    setUser(response.user)
    return response.user
  }, [])

  const logout = useCallback(async () => {
    try {
      await authService.logout()
    } finally {
      clearSession()
    }
  }, [clearSession])

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isLoading,
      sessionError,
      login,
      register,
      logout,
      refreshSession,
      retrySession,
      hasRole: (role) => normalizeRole(user?.role) === normalizeRole(role),
    }),
    [isLoading, login, logout, refreshSession, register, retrySession, sessionError, user],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
