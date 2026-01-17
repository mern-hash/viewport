import request from 'supertest'
import express from 'express'
import contentRoutes from '../../src/routes/content.js'
import { authenticateUser } from '../../src/middleware/auth.js'
import { db } from '../../src/services/database.js'
import { v4 as uuidv4 } from 'uuid'
import bcrypt from 'bcryptjs'

const app = express()
app.use(express.json())
app.use('/api/content', contentRoutes)

describe('Content Routes', () => {
  let testUserId: string
  let testTenantId: string
  let testToken: string
  let testContentId: string

  beforeAll(async () => {
    // Create test tenant with unique slug
    testTenantId = uuidv4()
    const uniqueSlug = `test-tenant-${Date.now()}-${Math.random().toString(36).substring(7)}`
    await db.query(
      `INSERT INTO tenants (id, name, slug) VALUES ($1, $2, $3)`,
      [testTenantId, 'Test Tenant', uniqueSlug]
    )

    // Create test user
    testUserId = uuidv4()
    const passwordHash = await bcrypt.hash('testpassword', 10)
    await db.query(
      `INSERT INTO auth.users (id, email, encrypted_password, tenant_id) 
       VALUES ($1, $2, $3, $4)`,
      [testUserId, 'content-test@example.com', passwordHash, testTenantId]
    )

    testToken = `local_${testUserId}`
  })

  afterAll(async () => {
    if (testContentId) {
      await db.query('DELETE FROM assets WHERE content_id = $1', [testContentId])
      await db.query('DELETE FROM content WHERE id = $1', [testContentId])
    }
    await db.query('DELETE FROM auth.users WHERE id = $1', [testUserId])
    await db.query('DELETE FROM tenants WHERE id = $1', [testTenantId])
  })

  describe('POST /api/content', () => {
    it('should create content with authentication', async () => {
      const response = await request(app)
        .post('/api/content')
        .set('Authorization', `Bearer ${testToken}`)
        .send({
          type: 'document',
          title: 'Test Document',
          privacy_mode: 'public',
          storage_path: 'documents/test.pdf',
          size: 1024,
          mime_type: 'application/pdf',
        })

      expect(response.status).toBe(201)
      expect(response.body.id).toBeDefined()
      expect(response.body.tenant_id).toBe(testTenantId)
      expect(response.body.slug).toBeDefined()
      
      testContentId = response.body.id
    })

    it('should reject unauthenticated requests', async () => {
      const response = await request(app)
        .post('/api/content')
        .send({
          type: 'document',
          title: 'Test',
          privacy_mode: 'public',
          storage_path: 'test.pdf',
          size: 1024,
          mime_type: 'application/pdf',
        })

      expect(response.status).toBe(401)
    })
  })

  describe('GET /api/content', () => {
    it('should retrieve user content with tenant isolation', async () => {
      const response = await request(app)
        .get('/api/content')
        .set('Authorization', `Bearer ${testToken}`)

      expect(response.status).toBe(200)
      expect(Array.isArray(response.body)).toBe(true)
      expect(response.body.length).toBeGreaterThan(0)
      expect(response.body[0].tenant_id).toBe(testTenantId)
    })
  })

  describe('GET /api/content/:id', () => {
    it('should retrieve content by id with tenant isolation', async () => {
      const response = await request(app)
        .get(`/api/content/${testContentId}`)
        .set('Authorization', `Bearer ${testToken}`)

      expect(response.status).toBe(200)
      expect(response.body.id).toBe(testContentId)
      expect(response.body.tenant_id).toBe(testTenantId)
    })
  })

  describe('DELETE /api/content/:id', () => {
    it('should delete content', async () => {
      // Create content to delete
      const createResponse = await request(app)
        .post('/api/content')
        .set('Authorization', `Bearer ${testToken}`)
        .send({
          type: 'document',
          title: 'To Delete',
          privacy_mode: 'public',
          storage_path: 'documents/delete.pdf',
          size: 512,
          mime_type: 'application/pdf',
        })

      const contentId = createResponse.body.id

      const response = await request(app)
        .delete(`/api/content/${contentId}`)
        .set('Authorization', `Bearer ${testToken}`)

      expect(response.status).toBe(200)

      // Verify deletion
      const getResponse = await request(app)
        .get(`/api/content/${contentId}`)
        .set('Authorization', `Bearer ${testToken}`)

      expect(getResponse.status).toBe(404)
    })
  })
})
