import express from 'express'
import { authenticateUser, AuthRequest } from '../middleware/auth.js'
import { contentService } from '../services/contentService.js'
import { storageService } from '../services/storageService.js'
import { linkService } from '../services/linkService.js'
import { db } from '../services/database.js'
import multer from 'multer'
import path from 'path'
import { z } from 'zod'

const router = express.Router()

// Configure multer for file uploads
const upload = multer({
  dest: 'uploads/',
  limits: {
    fileSize: 100 * 1024 * 1024, // 100MB
  },
})

const createContentSchema = z.object({
  type: z.enum(['video', 'document']),
  title: z.string().min(1).max(255),
  privacy_mode: z.enum(['public', 'private', 'comment_access', 'password', 'unlisted']),
  password: z.string().optional(),
  storage_path: z.string(),
  size: z.number(),
  mime_type: z.string(),
  duration: z.number().optional(),
  pages: z.number().optional(),
})

// File upload endpoint
router.post('/upload', authenticateUser, upload.single('file'), async (req: AuthRequest, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file provided' })
    }

    const fileType = req.body.type || 'document'
    const fileName = `${Date.now()}_${req.file.originalname}`
    const filePath = fileType === 'video' 
      ? `videos/${fileName}`
      : `documents/${fileName}`

    // Move file to permanent location (in production, upload to cloud storage)
    const fs = await import('fs')
    const uploadsDir = 'uploads'
    const finalDir = path.join(uploadsDir, fileType === 'video' ? 'videos' : 'documents')
    
    // Ensure directory exists
    if (!fs.existsSync(finalDir)) {
      fs.mkdirSync(finalDir, { recursive: true })
    }

    const finalPath = path.join(finalDir, fileName)
    fs.renameSync(req.file.path, finalPath)

    // Return storage path (relative to uploads directory)
    res.json({
      storage_path: `${fileType === 'video' ? 'videos' : 'documents'}/${fileName}`,
      size: req.file.size,
      mime_type: req.file.mimetype,
    })
  } catch (error: any) {
    res.status(500).json({ error: error.message })
  }
})

// Get signed URL for content (for local dev, return direct file path)
router.get('/url', async (req, res) => {
  try {
    const filePath = req.query.path as string
    if (!filePath) {
      return res.status(400).json({ error: 'Path parameter required' })
    }

    // Generate file URL using configured API URL
    const apiUrl = process.env.API_URL || process.env.FRONTEND_URL?.replace(':3000', ':3001') || 'http://localhost:3001'
    const url = `${apiUrl}/api/content/file/${encodeURIComponent(filePath)}`
    res.json({ url })
  } catch (error: any) {
    res.status(500).json({ error: error.message })
  }
})

// Handle CORS preflight for file serving
router.options('/file/:path(*)', (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Range, Content-Type, Accept, Authorization')
  res.setHeader('Access-Control-Expose-Headers', 'Content-Length, Content-Range, Accept-Ranges')
  res.setHeader('Access-Control-Max-Age', '86400')
  res.sendStatus(204)
})

// Serve uploaded files
router.get('/file/:path(*)', async (req, res) => {
  try {
    const filePath = decodeURIComponent(req.params.path)
    const fs = await import('fs')
    const pathModule = await import('path')
    
    // Try multiple possible locations
    const possiblePaths = [
      pathModule.join(process.cwd(), 'uploads', filePath), // Root uploads/
      pathModule.join(process.cwd(), 'backend', 'uploads', filePath), // backend/uploads/
      pathModule.join('uploads', filePath), // Relative to backend
    ]
    
    let fullPath: string | null = null
    for (const possiblePath of possiblePaths) {
      if (fs.existsSync(possiblePath)) {
        fullPath = possiblePath
        break
      }
    }
    
    if (!fullPath) {
      console.error(`File not found. Tried: ${possiblePaths.join(', ')}`)
      return res.status(404).json({ error: 'File not found' })
    }

    // Set appropriate content type
    const ext = pathModule.extname(filePath).toLowerCase()
    const contentTypeMap: Record<string, string> = {
      '.pdf': 'application/pdf',
      '.webm': 'video/webm',
      '.mp4': 'video/mp4',
      '.mov': 'video/quicktime',
      '.avi': 'video/x-msvideo',
    }
    const contentType = contentTypeMap[ext] || 'application/octet-stream'
    
    // Get file stats for Content-Length
    const stats = fs.statSync(fullPath)
    
    // Set headers for proper video streaming and CORS
    res.setHeader('Content-Type', contentType)
    res.setHeader('Content-Length', stats.size)
    res.setHeader('Accept-Ranges', 'bytes')
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Range, Content-Type, Accept, Authorization')
    res.setHeader('Access-Control-Expose-Headers', 'Content-Length, Content-Range, Accept-Ranges')
    
    // Handle range requests for video seeking
    const range = req.headers.range
    if (range && contentType.startsWith('video/')) {
      const parts = range.replace(/bytes=/, '').split('-')
      const start = parseInt(parts[0], 10)
      const end = parts[1] ? parseInt(parts[1], 10) : stats.size - 1
      const chunkSize = end - start + 1
      
      res.status(206)
      res.setHeader('Content-Range', `bytes ${start}-${end}/${stats.size}`)
      res.setHeader('Content-Length', chunkSize)
      
      const stream = fs.createReadStream(fullPath, { start, end })
      stream.pipe(res)
    } else {
      res.sendFile(pathModule.resolve(fullPath))
    }
  } catch (error: any) {
    console.error('Error serving file:', error)
    res.status(500).json({ error: error.message })
  }
})

// Get all content for authenticated user
router.get('/', authenticateUser, async (req: AuthRequest, res) => {
  try {
    const content = await contentService.getUserContent(req.user!.id, req.user!.tenant_id)
    
    // Add file URLs to each content item
    const contentWithUrls = content.map((item: any) => {
      if (item.asset && item.asset.storage_path) {
        const apiUrl = process.env.API_URL || process.env.FRONTEND_URL?.replace(':3000', ':3001') || 'http://localhost:3001'
        const fileUrl = `${apiUrl}/api/content/file/${encodeURIComponent(item.asset.storage_path)}`
        return {
          ...item,
          file_url: fileUrl,
        }
      }
      return item
    })
    
    res.json(contentWithUrls)
  } catch (error: any) {
    res.status(500).json({ error: error.message })
  }
})

// Get signed URL for content asset by ID
// Allow public access for public/comment_access content, require auth for private/password
router.get('/:id/url', async (req, res) => {
  try {
    // Try to get content without tenant check first (for public access)
    const content = await contentService.getContentById(req.params.id)
    if (!content || !content.asset) {
      return res.status(404).json({ error: 'Content not found' })
    }

    // Check if content requires authentication
    const requiresAuth = content.privacy_mode === 'private' || content.privacy_mode === 'password'
    
    if (requiresAuth) {
      // For password-protected content, allow password verification
      if (content.privacy_mode === 'password') {
        const password = req.query.password as string | undefined
        if (password) {
          // Verify password
          const isValid = await contentService.verifyPassword(content.id, password)
          if (!isValid) {
            return res.status(401).json({ error: 'Invalid password' })
          }
          // Password verified, allow access
        } else {
          // No password provided, check for authentication
          const authHeader = req.headers.authorization
          if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return res.status(401).json({ error: 'Password or authentication required' })
          }

          const token = authHeader.substring(7)
          if (!token.startsWith('local_')) {
            return res.status(401).json({ error: 'Invalid token format' })
          }

          const userId = token.replace('local_', '')
          const userResult = await db.query(
            'SELECT tenant_id FROM auth.users WHERE id = $1',
            [userId]
          )

          if (userResult.rows.length === 0) {
            return res.status(401).json({ error: 'User not found' })
          }

          const tenantId = userResult.rows[0].tenant_id
          
          // Verify tenant matches
          if (content.tenant_id !== tenantId) {
            return res.status(403).json({ error: 'Access denied' })
          }
        }
      } else {
        // For private content, require authentication
        const authHeader = req.headers.authorization
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
          return res.status(401).json({ error: 'Unauthorized' })
        }

        const token = authHeader.substring(7)
        if (!token.startsWith('local_')) {
          return res.status(401).json({ error: 'Invalid token format' })
        }

        const userId = token.replace('local_', '')
        const userResult = await db.query(
          'SELECT tenant_id FROM auth.users WHERE id = $1',
          [userId]
        )

        if (userResult.rows.length === 0) {
          return res.status(401).json({ error: 'User not found' })
        }

        const tenantId = userResult.rows[0].tenant_id
        
        // Verify tenant matches
        if (content.tenant_id !== tenantId) {
          return res.status(403).json({ error: 'Access denied' })
        }
      }
    }

    // Generate file URL using configured API URL
    const apiUrl = process.env.API_URL || process.env.FRONTEND_URL?.replace(':3000', ':3001') || 'http://localhost:3001'
    const url = `${apiUrl}/api/content/file/${encodeURIComponent(content.asset.storage_path)}`
    res.json({ url })
  } catch (error: any) {
    res.status(500).json({ error: error.message })
  }
})

// Get single content item
router.get('/:id', async (req, res) => {
  try {
    const content = await contentService.getContentById(req.params.id)
    if (!content) {
      return res.status(404).json({ error: 'Content not found' })
    }
    res.json(content)
  } catch (error: any) {
    res.status(500).json({ error: error.message })
  }
})

// Get content by slug (for public viewing)
router.get('/slug/:slug', async (req, res) => {
  try {
    const password = req.query.password as string | undefined
    const content = await contentService.getContentBySlug(req.params.slug)
    if (!content) {
      return res.status(404).json({ error: 'Content not found' })
    }

    // Check password if required
    if (content.privacy_mode === 'password') {
      if (!password) {
        // Return basic content info for password prompt, but indicate password is required
        return res.status(401).json({ 
          error: 'Password required', 
          requiresPassword: true,
          content: {
            id: content.id,
            title: content.title,
            type: content.type,
            privacy_mode: content.privacy_mode
          }
        })
      }
      const isValid = await contentService.verifyPassword(content.id, password)
      if (!isValid) {
        return res.status(401).json({ error: 'Invalid password' })
      }
    }

    res.json(content)
  } catch (error: any) {
    res.status(500).json({ error: error.message })
  }
})

// Create new content
router.post('/', authenticateUser, async (req: AuthRequest, res) => {
  try {
    const data = createContentSchema.parse(req.body)
    const slug = linkService.generateSlug()

    const content = await contentService.createContent({
      ...data,
      owner_id: req.user!.id,
      slug,
    })

    res.status(201).json(content)
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Invalid input', details: error.errors })
    }
    res.status(500).json({ error: error.message })
  }
})

// Update content (privacy mode, title, etc.)
router.patch('/:id', authenticateUser, async (req: AuthRequest, res) => {
  try {
    const content = await contentService.getContentById(req.params.id, req.user!.tenant_id)
    if (!content) {
      return res.status(404).json({ error: 'Content not found' })
    }

    if (content.owner_id !== req.user!.id) {
      return res.status(403).json({ error: 'Forbidden' })
    }

    const updateSchema = z.object({
      title: z.string().min(1).max(255).optional(),
      privacy_mode: z.enum(['public', 'private', 'comment_access', 'password', 'unlisted']).optional(),
      password: z.string().optional(),
      storage_path: z.string().optional(),
      size: z.number().optional(),
    })

    const data = updateSchema.parse(req.body)
    
    // If updating privacy mode to password, require password (unless already password mode)
    if (data.privacy_mode === 'password' && !data.password && content.privacy_mode !== 'password') {
      return res.status(400).json({ error: 'Password is required for password-protected content' })
    }

    // Hash password if provided
    let passwordHash: string | null = null
    if (data.password) {
      // New password provided - hash it
      const bcrypt = await import('bcryptjs')
      passwordHash = await bcrypt.default.hash(data.password, 10)
    } else if (data.privacy_mode === 'password' && content.privacy_mode === 'password') {
      // Changing to password mode but already password mode and no new password - keep existing
      const contentWithPassword = await db.query(
        'SELECT password_hash FROM content WHERE id = $1',
        [req.params.id]
      )
      if (contentWithPassword.rows.length > 0) {
        passwordHash = contentWithPassword.rows[0].password_hash
      }
    } else if (data.privacy_mode && data.privacy_mode !== 'password') {
      // Changing away from password mode - clear password hash
      passwordHash = null
    }

    const updateFields: string[] = []
    const updateValues: any[] = []
    let paramIndex = 1

    if (data.title) {
      updateFields.push(`title = $${paramIndex++}`)
      updateValues.push(data.title)
    }

    if (data.privacy_mode) {
      updateFields.push(`privacy_mode = $${paramIndex++}`)
      updateValues.push(data.privacy_mode)
    }

    if (passwordHash !== undefined) {
      updateFields.push(`password_hash = $${paramIndex++}`)
      updateValues.push(passwordHash)
    }

    // Handle asset updates separately
    if (data.storage_path || data.size) {
      const assetUpdateFields: string[] = []
      const assetUpdateValues: any[] = []
      let assetParamIndex = 1

      if (data.storage_path) {
        assetUpdateFields.push(`storage_path = $${assetParamIndex++}`)
        assetUpdateValues.push(data.storage_path)
      }

      if (data.size) {
        assetUpdateFields.push(`size = $${assetParamIndex++}`)
        assetUpdateValues.push(data.size)
      }

      if (assetUpdateFields.length > 0) {
        assetUpdateValues.push(req.params.id)
        const assetQuery = `
          UPDATE assets 
          SET ${assetUpdateFields.join(', ')}
          WHERE content_id = $${assetParamIndex}
        `
        await db.query(assetQuery, assetUpdateValues)
      }
    }

    // If no content fields to update but we updated assets, still return success
    if (updateFields.length === 0) {
      if (data.storage_path || data.size) {
        const updatedContent = await contentService.getContentById(req.params.id, req.user!.tenant_id)
        return res.json(updatedContent)
      }
      return res.status(400).json({ error: 'No fields to update' })
    }

    updateValues.push(req.params.id)

    const query = `
      UPDATE content 
      SET ${updateFields.join(', ')}
      WHERE id = $${paramIndex}
      RETURNING *
    `

    const result = await db.query(query, updateValues)
    
    // Get full content with asset
    const fullContent = await contentService.getContentById(req.params.id, req.user!.tenant_id)
    res.json(fullContent)
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Invalid input', details: error.errors })
    }
    res.status(500).json({ error: error.message })
  }
})

// Delete content
router.delete('/:id', authenticateUser, async (req: AuthRequest, res) => {
  try {
    const content = await contentService.getContentById(req.params.id)
    if (!content) {
      return res.status(404).json({ error: 'Content not found' })
    }

    if (content.owner_id !== req.user!.id) {
      return res.status(403).json({ error: 'Forbidden' })
    }

    await contentService.deleteContent(req.params.id)
    res.json({ message: 'Content deleted' })
  } catch (error: any) {
    res.status(500).json({ error: error.message })
  }
})

// Bulk delete endpoint
router.post('/bulk-delete', authenticateUser, async (req: AuthRequest, res) => {
  try {
    const { ids } = req.body
    
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ error: 'Content IDs array required' })
    }

    // Verify all content belongs to the user
    for (const id of ids) {
      const content = await contentService.getContentById(id)
      if (!content) {
        return res.status(404).json({ error: `Content ${id} not found` })
      }
      if (content.owner_id !== req.user!.id) {
        return res.status(403).json({ error: `Forbidden: Content ${id}` })
      }
    }

    // Delete all content
    await Promise.all(ids.map(id => contentService.deleteContent(id)))
    
    res.json({ message: `${ids.length} content item(s) deleted` })
  } catch (error: any) {
    res.status(500).json({ error: error.message })
  }
})

export default router
