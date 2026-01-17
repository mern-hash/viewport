import axios from 'axios'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001'

// Create a separate axios instance for auth to avoid circular dependency
const authApi = axios.create({
  baseURL: `${API_URL}/api`,
})

export interface User {
  id: string
  email: string
  tenant_id?: string
}

export interface AuthResponse {
  user: User
  access_token: string
}

class AuthService {
  private tokenKey = import.meta.env.VITE_TOKEN_KEY || 'viewpulse_token'
  private userKey = import.meta.env.VITE_USER_KEY || 'viewpulse_user'

  async signUp(email: string, password: string): Promise<AuthResponse> {
    const response = await authApi.post('/auth/signup', { email, password })
    const data: AuthResponse = response.data
    this.setAuth(data)
    return data
  }

  async signIn(email: string, password: string): Promise<AuthResponse> {
    const response = await authApi.post('/auth/signin', { email, password })
    const data: AuthResponse = response.data
    this.setAuth(data)
    return data
  }

  async getCurrentUser(): Promise<User | null> {
    const token = this.getToken()
    if (!token) return null

    try {
      const response = await authApi.get('/auth/user', {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })
      return response.data.user
    } catch (error) {
      this.clearAuth()
      return null
    }
  }

  signOut(): void {
    this.clearAuth()
  }

  getToken(): string | null {
    return localStorage.getItem(this.tokenKey)
  }

  getUser(): User | null {
    const userStr = localStorage.getItem(this.userKey)
    return userStr ? JSON.parse(userStr) : null
  }

  private setAuth(data: AuthResponse): void {
    localStorage.setItem(this.tokenKey, data.access_token)
    localStorage.setItem(this.userKey, JSON.stringify(data.user))
  }

  private clearAuth(): void {
    localStorage.removeItem(this.tokenKey)
    localStorage.removeItem(this.userKey)
  }
}

export const authService = new AuthService()
