import axios from 'axios'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001'

export const api = axios.create({
  baseURL: `${API_URL}/api`,
})

// Add auth token to requests
api.interceptors.request.use((config) => {
  // Get token from localStorage directly to avoid circular dependency
  const tokenKey = import.meta.env.VITE_TOKEN_KEY || 'viewpulse_token'
  const token = localStorage.getItem(tokenKey)
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

// Handle 401 errors - redirect to login
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      // Clear auth data
      const tokenKey = import.meta.env.VITE_TOKEN_KEY || 'viewpulse_token'
      const userKey = import.meta.env.VITE_USER_KEY || 'viewpulse_user'
      localStorage.removeItem(tokenKey)
      localStorage.removeItem(userKey)
      
      // Only redirect if we're not already on the login page
      if (!window.location.pathname.includes('/login')) {
        window.location.href = '/login'
      }
    }
    return Promise.reject(error)
  }
)
