import { Request, Response, NextFunction } from 'express'
import { contentService } from '../services/contentService.js'
import { db } from '../services/database.js'

export interface AccessRequest extends Request {
  content?: any
  viewerId?: string
}

export async function checkContentAccess(
  req: AccessRequest,
  res: Response,
  next: NextFunction
) {
  const { slug } = req.params
  const password = req.body.password || req.query.password

  try {
    const content = await contentService.getContentBySlug(slug)

    if (!content) {
      return res.status(404).json({ error: 'Content not found' })
    }

    // Check if content has expired
    if (content.expires_at && new Date(content.expires_at) < new Date()) {
      return res.status(410).json({ error: 'Content has expired' })
    }

    // Check privacy mode
    if (content.privacy_mode === 'password') {
      if (!password) {
        return res.status(401).json({ error: 'Password required', requiresPassword: true })
      }

      const isValid = await contentService.verifyPassword(content.id, password)
      if (!isValid) {
        return res.status(401).json({ error: 'Invalid password' })
      }
    }

    // Get viewer ID if authenticated
    let viewerId: string | undefined
    const authHeader = req.headers.authorization
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.substring(7)
      if (token.startsWith('local_')) {
        viewerId = token.replace('local_', '')
      }
    }

    req.content = content
    req.viewerId = viewerId

    next()
  } catch (error: any) {
    res.status(500).json({ error: error.message })
  }
}
