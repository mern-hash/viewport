import { contentService } from '../../src/services/contentService.js'
import { db } from '../../src/services/database.js'
import { v4 as uuidv4 } from 'uuid'
import bcrypt from 'bcryptjs'

describe('ContentService', () => {
  let testUserId: string
  let testTenantId: string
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
      [testUserId, 'test@example.com', passwordHash, testTenantId]
    )
  })

  afterAll(async () => {
    // Clean up test data
    if (testContentId) {
      await db.query('DELETE FROM content WHERE id = $1', [testContentId])
    }
    await db.query('DELETE FROM auth.users WHERE id = $1', [testUserId])
    await db.query('DELETE FROM tenants WHERE id = $1', [testTenantId])
  })

  describe('createContent', () => {
    it('should create content with tenant_id', async () => {
      const slug = `test-${uuidv4()}`
      const content = await contentService.createContent({
        type: 'document',
        title: 'Test Document',
        owner_id: testUserId,
        privacy_mode: 'public',
        storage_path: 'documents/test.pdf',
        size: 1024,
        mime_type: 'application/pdf',
        slug,
      })

      expect(content).toBeDefined()
      expect(content.id).toBeDefined()
      expect(content.tenant_id).toBe(testTenantId)
      expect(content.title).toBe('Test Document')
      
      testContentId = content.id
    })

    it('should create content with password protection', async () => {
      const slug = `test-pwd-${uuidv4()}`
      const content = await contentService.createContent({
        type: 'document',
        title: 'Protected Document',
        owner_id: testUserId,
        privacy_mode: 'password',
        password: 'secret123',
        storage_path: 'documents/protected.pdf',
        size: 2048,
        mime_type: 'application/pdf',
        slug,
      })

      expect(content.password_hash).toBeDefined()
      
      // Clean up
      await db.query('DELETE FROM content WHERE id = $1', [content.id])
    })
  })

  describe('getContentById', () => {
    it('should retrieve content by id with tenant isolation', async () => {
      const content = await contentService.getContentById(testContentId, testTenantId)
      expect(content).toBeDefined()
      expect(content?.id).toBe(testContentId)
      expect(content?.tenant_id).toBe(testTenantId)
    })

    it('should return null for content from different tenant', async () => {
      const otherTenantId = uuidv4()
      const content = await contentService.getContentById(testContentId, otherTenantId)
      expect(content).toBeNull()
    })
  })

  describe('getUserContent', () => {
    it('should retrieve user content with tenant isolation', async () => {
      const content = await contentService.getUserContent(testUserId, testTenantId)
      expect(Array.isArray(content)).toBe(true)
      expect(content.length).toBeGreaterThan(0)
      expect(content[0].tenant_id).toBe(testTenantId)
    })
  })

  describe('verifyPassword', () => {
    it('should verify correct password', async () => {
      const slug = `test-verify-${uuidv4()}`
      const content = await contentService.createContent({
        type: 'document',
        title: 'Password Test',
        owner_id: testUserId,
        privacy_mode: 'password',
        password: 'correctpass',
        storage_path: 'documents/pass.pdf',
        size: 512,
        mime_type: 'application/pdf',
        slug,
      })

      const isValid = await contentService.verifyPassword(content.id, 'correctpass')
      expect(isValid).toBe(true)

      const isInvalid = await contentService.verifyPassword(content.id, 'wrongpass')
      expect(isInvalid).toBe(false)

      // Clean up
      await db.query('DELETE FROM content WHERE id = $1', [content.id])
    })
  })
})
