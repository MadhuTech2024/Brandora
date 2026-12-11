import { useCallback, useEffect, useMemo, useState } from 'react'

import { authService } from '../services/authService'
import { authTokenStore } from '../services/authTokenStore'
import { AuthContext } from './authContext'

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [isLoading, setIsLoading] = useState(true)

  const clearSession = useCallback(() => {
    authTokenStore.clear()
    setUser(null)
  }, [])

  const refreshSession = useCallback(async () => {
    try {
      const response = await authService.refreshSession()
      if (!response?.user) {
        clearSession()
        return null
      }
      setUser(response.user)
      return response.user
    } catch {
      clearSession()
      return null
    }
  }, [clearSession])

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
    window.addEventListener('adconnect:session-expired', handleExpired)

    return () => {
      active = false
      window.removeEventListener('adconnect:session-expired', handleExpired)
    }
  }, [clearSession, refreshSession])

  const login = useCallback(async (credentials) => {
    const response = await authService.login(credentials)
    setUser(response.user)
    return response.user
  }, [])

  const register = useCallback(async (details) => {
    const response = await authService.register(details)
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
      login,
      register,
      logout,
      refreshSession,
      hasRole: (role) => user?.role === role,
    }),
    [isLoading, login, logout, refreshSession, register, user],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
