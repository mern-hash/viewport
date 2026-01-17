import { createContext, useContext, useEffect, useState, useMemo, useCallback, ReactNode } from 'react'
import { authService, User } from '../services/authService'

interface AuthContextType {
  user: User | null
  loading: boolean
  signIn: (email: string, password: string) => Promise<void>
  signUp: (email: string, password: string) => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    // Get initial user from storage or API
    const initAuth = async () => {
      const storedUser = authService.getUser()
      if (storedUser) {
        setUser(storedUser)
        // Verify token is still valid
        try {
          const currentUser = await authService.getCurrentUser()
          setUser(currentUser)
        } catch {
          // Token invalid, clear auth
          authService.signOut()
          setUser(null)
        }
      }
      setLoading(false)
    }

    initAuth()
  }, [])

  const signIn = useCallback(async (email: string, password: string) => {
    const response = await authService.signIn(email, password)
    setUser(response.user)
  }, [])

  const signUp = useCallback(async (email: string, password: string) => {
    const response = await authService.signUp(email, password)
    setUser(response.user)
  }, [])

  const signOut = useCallback(async () => {
    authService.signOut()
    setUser(null)
  }, [])

  const value = useMemo(
    () => ({ user, loading, signIn, signUp, signOut }),
    [user, loading, signIn, signUp, signOut]
  )

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
