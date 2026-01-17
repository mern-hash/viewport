import { supabase } from './supabase.js'
import { db } from './database.js'
import bcrypt from 'bcryptjs'
import { linkService } from './linkService.js'

interface CreateContentData {
  type: 'video' | 'document'
  title: string
  owner_id: string
  privacy_mode: 'public' | 'private' | 'comment_access' | 'password' | 'unlisted'
  password?: string
  storage_path: string
  size: number
  mime_type: string
  duration?: number
  pages?: number
  slug: string
}

export const contentService = {
  async createContent(data: CreateContentData) {
    let passwordHash: string | null = null
    if (data.privacy_mode === 'password' && data.password) {
      passwordHash = await bcrypt.hash(data.password, 10)
    }

    // Get user's tenant_id
    const userResult = await db.query(
      'SELECT tenant_id FROM auth.users WHERE id = $1',
      [data.owner_id]
    )
    
    if (userResult.rows.length === 0) {
      throw new Error('User not found')
    }
    
    const tenantId = userResult.rows[0].tenant_id

    // Create content record using direct database connection
    const contentResult = await db.query(
      `INSERT INTO content (type, title, owner_id, tenant_id, privacy_mode, password_hash, slug)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [data.type, data.title, data.owner_id, tenantId, data.privacy_mode, passwordHash, data.slug]
    )

    if (contentResult.rows.length === 0) {
      throw new Error('Failed to create content')
    }

    const content = contentResult.rows[0]

    // Create asset record
    const assetResult = await db.query(
      `INSERT INTO assets (content_id, storage_path, duration, pages, size, mime_type)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [content.id, data.storage_path, data.duration || null, data.pages || null, data.size, data.mime_type]
    )

    if (assetResult.rows.length === 0) {
      // Rollback content creation
      await db.query('DELETE FROM content WHERE id = $1', [content.id])
      throw new Error('Failed to create asset')
    }

    return {
      ...content,
      asset: assetResult.rows[0],
    }
  },

  async getContentById(id: string, tenantId?: string) {
    let query = 'SELECT * FROM content WHERE id = $1'
    const params: any[] = [id]
    
    if (tenantId) {
      query += ' AND tenant_id = $2'
      params.push(tenantId)
    }
    
    const contentResult = await db.query(query, params)

    if (contentResult.rows.length === 0) {
      return null
    }

    const content = contentResult.rows[0]

    const assetResult = await db.query(
      'SELECT * FROM assets WHERE content_id = $1',
      [id]
    )

    return {
      ...content,
      asset: assetResult.rows[0] || null,
    }
  },

  async getContentBySlug(slug: string) {
    const contentResult = await db.query(
      'SELECT * FROM content WHERE slug = $1',
      [slug]
    )

    if (contentResult.rows.length === 0) {
      return null
    }

    const content = contentResult.rows[0]

    const assetResult = await db.query(
      'SELECT * FROM assets WHERE content_id = $1',
      [content.id]
    )

    return {
      ...content,
      asset: assetResult.rows[0] || null,
    }
  },

  async getUserContent(ownerId: string, tenantId?: string) {
    let query = `SELECT c.*
       FROM content c
       WHERE c.owner_id = $1`
    const params: any[] = [ownerId]
    
    if (tenantId) {
      query += ' AND c.tenant_id = $2'
      params.push(tenantId)
    }
    
    query += ' ORDER BY c.created_at DESC'
    
    const contentResult = await db.query(query, params)

    // Get assets and engagement for each content item
    const contentWithDetails = await Promise.all(
      contentResult.rows.map(async (item: any) => {
        const assetResult = await db.query(
          'SELECT * FROM assets WHERE content_id = $1 LIMIT 1',
          [item.id]
        )
        
        const engagementResult = await db.query(
          'SELECT * FROM engagement_aggregates WHERE content_id = $1 LIMIT 1',
          [item.id]
        )

        return {
          ...item,
          asset: assetResult.rows[0] || null,
          engagement: engagementResult.rows[0] || null,
        }
      })
    )

    return contentWithDetails
  },

  async deleteContent(id: string) {
    // Delete asset first (foreign key constraint)
    await db.query('DELETE FROM assets WHERE content_id = $1', [id])

    // Delete content
    await db.query('DELETE FROM content WHERE id = $1', [id])
  },

  async verifyPassword(contentId: string, password: string): Promise<boolean> {
    const result = await db.query(
      'SELECT password_hash FROM content WHERE id = $1',
      [contentId]
    )

    if (result.rows.length === 0 || !result.rows[0].password_hash) {
      return false
    }

    return bcrypt.compare(password, result.rows[0].password_hash)
  },
}
