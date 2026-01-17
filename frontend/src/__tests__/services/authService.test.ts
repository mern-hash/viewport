import { describe, it, expect, vi, beforeEach } from 'vitest'

// Create shared mock functions that will be used
let mockPost: ReturnType<typeof vi.fn>
let mockGet: ReturnType<typeof vi.fn>

// Mock axios module BEFORE importing authService
vi.mock('axios', () => {
  mockPost = vi.fn()
  mockGet = vi.fn()
  
  return {
    default: {
      create: vi.fn(() => ({
        post: mockPost,
        get: mockGet,
      })),
    },
  }
})

// Now import authService (it will use the mocked axios)
import { authService } from '../../services/authService'

describe('AuthService', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.clearAllMocks()
  })

  describe('signUp', () => {
    it('should sign up user and store token', async () => {
      const mockResponse = {
        data: {
          user: { id: '123', email: 'test@example.com' },
          access_token: 'local_123',
        },
      }

      mockPost.mockResolvedValue(mockResponse)

      const result = await authService.signUp('test@example.com', 'password123')

      expect(result.user.email).toBe('test@example.com')
      expect(localStorage.getItem('viewpulse_token')).toBe('local_123')
    })
  })

  describe('signIn', () => {
    it('should sign in user and store token', async () => {
      const mockResponse = {
        data: {
          user: { id: '123', email: 'test@example.com' },
          access_token: 'local_123',
        },
      }

      mockPost.mockResolvedValue(mockResponse)

      const result = await authService.signIn('test@example.com', 'password123')

      expect(result.user.email).toBe('test@example.com')
      expect(localStorage.getItem('viewpulse_token')).toBe('local_123')
    })
  })

  describe('signOut', () => {
    it('should clear stored auth data', () => {
      localStorage.setItem('viewpulse_token', 'local_123')
      localStorage.setItem('viewpulse_user', JSON.stringify({ id: '123' }))

      authService.signOut()

      expect(localStorage.getItem('viewpulse_token')).toBeNull()
      expect(localStorage.getItem('viewpulse_user')).toBeNull()
    })
  })

  describe('getUser', () => {
    it('should return stored user', () => {
      const user = { id: '123', email: 'test@example.com' }
      localStorage.setItem('viewpulse_user', JSON.stringify(user))

      const result = authService.getUser()

      expect(result).toEqual(user)
    })

    it('should return null if no user stored', () => {
      const result = authService.getUser()
      expect(result).toBeNull()
    })
  })
})
