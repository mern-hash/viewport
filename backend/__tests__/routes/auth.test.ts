import request from 'supertest'
import express from 'express'
import authRoutes from '../../src/routes/auth.js'
import { db } from '../../src/services/database.js'
import { v4 as uuidv4 } from 'uuid'
import bcrypt from 'bcryptjs'

const app = express()
app.use(express.json())
app.use('/api/auth', authRoutes)

describe('Auth Routes', () => {
  let testUserId: string
  let testTenantId: string

  beforeAll(async () => {
    // Create test tenant with unique slug
    testTenantId = uuidv4()
    const uniqueSlug = `test-tenant-${Date.now()}-${Math.random().toString(36).substring(7)}`
    await db.query(
      `INSERT INTO tenants (id, name, slug) VALUES ($1, $2, $3)`,
      [testTenantId, 'Test Tenant', uniqueSlug]
    )
  })

  afterAll(async () => {
    if (testUserId) {
      await db.query('DELETE FROM auth.users WHERE id = $1', [testUserId])
    }
    await db.query('DELETE FROM tenants WHERE id = $1', [testTenantId])
  })

  describe('POST /api/auth/signup', () => {
    it('should create a new user with tenant', async () => {
      const email = `test-${uuidv4()}@example.com`
      const response = await request(app)
        .post('/api/auth/signup')
        .send({
          email,
          password: 'password123',
        })

      expect(response.status).toBe(201)
      expect(response.body.user).toBeDefined()
      expect(response.body.user.email).toBe(email)
      expect(response.body.user.tenant_id).toBeDefined()
      expect(response.body.access_token).toContain('local_')

      testUserId = response.body.user.id
    })

    it('should reject duplicate email', async () => {
      const email = `duplicate-${uuidv4()}@example.com`
      
      await request(app)
        .post('/api/auth/signup')
        .send({ email, password: 'password123' })

      const response = await request(app)
        .post('/api/auth/signup')
        .send({ email, password: 'password123' })

      expect(response.status).toBe(400)
      expect(response.body.error).toBe('User already exists')
    })

    it('should validate email format', async () => {
      const response = await request(app)
        .post('/api/auth/signup')
        .send({
          email: 'invalid-email',
          password: 'password123',
        })

      expect(response.status).toBe(400)
    })
  })

  describe('POST /api/auth/signin', () => {
    it('should sign in with correct credentials', async () => {
      const email = `signin-${uuidv4()}@example.com`
      const password = 'password123'
      
      // Create user first
      const signupResponse = await request(app)
        .post('/api/auth/signup')
        .send({ email, password })

      const response = await request(app)
        .post('/api/auth/signin')
        .send({ email, password })

      expect(response.status).toBe(200)
      expect(response.body.user).toBeDefined()
      expect(response.body.access_token).toBeDefined()
    })

    it('should reject incorrect password', async () => {
      const email = `wrongpass-${uuidv4()}@example.com`
      const password = 'password123'
      
      await request(app)
        .post('/api/auth/signup')
        .send({ email, password })

      const response = await request(app)
        .post('/api/auth/signin')
        .send({ email, password: 'wrongpassword' })

      expect(response.status).toBe(401)
      expect(response.body.error).toBe('Invalid email or password')
    })
  })

  describe('GET /api/auth/user', () => {
    it('should return current user with valid token', async () => {
      const email = `getuser-${uuidv4()}@example.com`
      
      const signupResponse = await request(app)
        .post('/api/auth/signup')
        .send({ email, password: 'password123' })

      const token = signupResponse.body.access_token

      const response = await request(app)
        .get('/api/auth/user')
        .set('Authorization', `Bearer ${token}`)

      expect(response.status).toBe(200)
      expect(response.body.user).toBeDefined()
      expect(response.body.user.email).toBe(email)
    })

    it('should reject request without token', async () => {
      const response = await request(app)
        .get('/api/auth/user')

      expect(response.status).toBe(401)
    })
  })
})
