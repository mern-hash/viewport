import express from 'express'
import { db } from '../services/database.js'
import { notificationService } from '../services/notificationService.js'
import { z } from 'zod'

const router = express.Router()

const createCommentSchema = z.object({
  content_id: z.string().uuid(),
  session_id: z.string().uuid().optional(),
  page_number: z.number().optional(),
  timestamp_seconds: z.number().optional(), // For video comments
  text: z.string().min(1).max(2000),
  viewer_name: z.string().max(100).optional(),
  anonymous_id: z.string().optional(),
  selected_text: z.string().max(1000).optional(),
  selection_start: z.number().optional(),
  selection_end: z.number().optional(),
  quote_context: z.string().max(500).optional(),
  parent_id: z.string().uuid().optional(),
})

// Get comment counts for multiple content IDs
router.post('/counts', async (req, res) => {
  try {
    const { content_ids } = req.body
    
    if (!Array.isArray(content_ids) || content_ids.length === 0) {
      return res.json({})
    }

    const result = await db.query(
      `SELECT content_id, COUNT(*) as count, 
        json_agg(json_build_object(
          'id', id,
          'text', text,
          'viewer_name', COALESCE(viewer_name, 'Anonymous'),
          'selected_text', selected_text,
          'created_at', created_at,
          'resolved', resolved
        ) ORDER BY created_at DESC) as recent_comments
      FROM comments 
      WHERE content_id = ANY($1) AND parent_id IS NULL
      GROUP BY content_id`,
      [content_ids]
    )

    // Transform to a map of content_id -> { count, recent_comments }
    const counts: Record<string, { count: number; recent_comments: any[] }> = {}
    for (const row of result.rows) {
      counts[row.content_id] = {
        count: parseInt(row.count),
        recent_comments: row.recent_comments.slice(0, 3),
      }
    }

    res.json(counts)
  } catch (error: any) {
    console.error('Error fetching comment counts:', error)
    res.status(500).json({ error: error.message })
  }
})

// Get comments for content (with replies)
router.get('/content/:contentId', async (req, res) => {
  try {
    const { contentId } = req.params
    const pageNumber = req.query.page ? parseInt(req.query.page as string) : undefined

    // Check if content allows comments (not private)
    const contentResult = await db.query(
      'SELECT privacy_mode FROM content WHERE id = $1',
      [contentId]
    )

    if (contentResult.rows.length === 0) {
      return res.status(404).json({ error: 'Content not found' })
    }

    const privacyMode = contentResult.rows[0].privacy_mode
    if (privacyMode === 'private') {
      return res.status(403).json({ error: 'Comments are disabled for this content' })
    }

    // Get parent comments
    let query = `
      SELECT c.*, 
        COALESCE(c.viewer_name, 'Anonymous') as display_name,
        (
          SELECT json_agg(json_build_object(
            'id', r.id,
            'text', r.text,
            'viewer_name', r.viewer_name,
            'display_name', COALESCE(r.viewer_name, 'Anonymous'),
            'created_at', r.created_at,
            'viewer_id', r.viewer_id
          ) ORDER BY r.created_at ASC)
          FROM comments r
          WHERE r.parent_id = c.id
        ) as replies
      FROM comments c
      WHERE c.content_id = $1 AND c.parent_id IS NULL
    `
    const params: any[] = [contentId]

    if (pageNumber !== undefined) {
      query += ` AND (c.page_number = $2 OR c.page_number IS NULL)`
      params.push(pageNumber)
    }

    query += ` ORDER BY c.resolved ASC, c.created_at DESC`

    const result = await db.query(query, params)
    
    // Process results to ensure replies is an array
    const comments = result.rows.map(row => ({
      ...row,
      replies: row.replies || []
    }))
    
    res.json(comments)
  } catch (error: any) {
    console.error('Error fetching comments:', error)
    res.status(500).json({ error: error.message })
  }
})

// Check if content allows comments
router.get('/content/:contentId/can-comment', async (req, res) => {
  try {
    const { contentId } = req.params

    const contentResult = await db.query(
      'SELECT privacy_mode FROM content WHERE id = $1',
      [contentId]
    )

    if (contentResult.rows.length === 0) {
      return res.status(404).json({ error: 'Content not found' })
    }

    const privacyMode = contentResult.rows[0].privacy_mode
    const canComment = ['public', 'comment_access', 'unlisted'].includes(privacyMode)

    res.json({ 
      canComment,
      privacyMode,
    })
  } catch (error: any) {
    console.error('Error checking comment permission:', error)
    res.status(500).json({ error: error.message })
  }
})

// Create a comment or reply
router.post('/', async (req, res) => {
  try {
    const data = createCommentSchema.parse(req.body)

    // Check if content allows comments
    const contentResult = await db.query(
      'SELECT privacy_mode, tenant_id, owner_id FROM content WHERE id = $1',
      [data.content_id]
    )

    if (contentResult.rows.length === 0) {
      return res.status(404).json({ error: 'Content not found' })
    }

    const { privacy_mode, tenant_id } = contentResult.rows[0]
    
    if (privacy_mode === 'private') {
      return res.status(403).json({ error: 'Comments are disabled for this content' })
    }

    // Get viewer ID from token if authenticated
    let viewerId: string | undefined
    const authHeader = req.headers.authorization
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.substring(7)
      if (token.startsWith('local_')) {
        viewerId = token.replace('local_', '')
      }
    }

    // If this is a reply, verify parent exists
    if (data.parent_id) {
      const parentResult = await db.query(
        'SELECT id, content_id FROM comments WHERE id = $1',
        [data.parent_id]
      )
      if (parentResult.rows.length === 0) {
        return res.status(404).json({ error: 'Parent comment not found' })
      }
      if (parentResult.rows[0].content_id !== data.content_id) {
        return res.status(400).json({ error: 'Parent comment belongs to different content' })
      }
    }

    const result = await db.query(
      `INSERT INTO comments (
        content_id, session_id, viewer_id, anonymous_id, viewer_name, 
        page_number, timestamp_seconds, text, selected_text, selection_start, selection_end, 
        quote_context, tenant_id, parent_id
      )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
       RETURNING *, COALESCE(viewer_name, 'Anonymous') as display_name`,
      [
        data.content_id,
        data.session_id || null,
        viewerId || null,
        data.anonymous_id || null,
        data.viewer_name || null,
        data.page_number || null,
        data.timestamp_seconds || null,
        data.text,
        data.selected_text || null,
        data.selection_start || null,
        data.selection_end || null,
        data.quote_context || null,
        tenant_id,
        data.parent_id || null,
      ]
    )

    const comment = result.rows[0]

    // Create notification for content owner (only for new comments, not replies)
    if (!data.parent_id) {
      try {
        await notificationService.createNotification({
          content_id: data.content_id,
          event_type: 'comment_added',
          viewer_id: viewerId,
          anonymous_id: data.anonymous_id,
        })
      } catch (notifError) {
        console.error('Failed to create notification:', notifError)
      }
    }

    res.status(201).json(comment)
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Invalid input', details: error.errors })
    }
    console.error('Error creating comment:', error)
    res.status(500).json({ error: error.message })
  }
})

// Mark comment as resolved/unresolved
router.patch('/:id/resolve', async (req, res) => {
  try {
    const { id } = req.params
    const { resolved } = req.body

    // Get viewer ID from token
    let viewerId: string | undefined
    const authHeader = req.headers.authorization
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.substring(7)
      if (token.startsWith('local_')) {
        viewerId = token.replace('local_', '')
      }
    }

    // Check if user is content owner or comment author
    const comment = await db.query(
      `SELECT c.*, content.owner_id as content_owner_id
       FROM comments c
       JOIN content ON content.id = c.content_id
       WHERE c.id = $1`,
      [id]
    )

    if (comment.rows.length === 0) {
      return res.status(404).json({ error: 'Comment not found' })
    }

    const canResolve = 
      comment.rows[0].viewer_id === viewerId ||
      comment.rows[0].content_owner_id === viewerId

    if (!canResolve) {
      return res.status(403).json({ error: 'Not authorized to resolve this comment' })
    }

    const result = await db.query(
      `UPDATE comments 
       SET resolved = $1, 
           resolved_at = $2,
           resolved_by = $3
       WHERE id = $4
       RETURNING *, COALESCE(viewer_name, 'Anonymous') as display_name`,
      [
        resolved,
        resolved ? new Date().toISOString() : null,
        resolved ? viewerId : null,
        id
      ]
    )

    res.json(result.rows[0])
  } catch (error: any) {
    console.error('Error resolving comment:', error)
    res.status(500).json({ error: error.message })
  }
})

// Delete a comment (owner only)
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params

    // Get viewer ID from token
    let viewerId: string | undefined
    const authHeader = req.headers.authorization
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.substring(7)
      if (token.startsWith('local_')) {
        viewerId = token.replace('local_', '')
      }
    }

    // Check if user owns the comment or the content
    const comment = await db.query(
      `SELECT c.*, content.owner_id as content_owner_id
       FROM comments c
       JOIN content ON content.id = c.content_id
       WHERE c.id = $1`,
      [id]
    )

    if (comment.rows.length === 0) {
      return res.status(404).json({ error: 'Comment not found' })
    }

    const canDelete = 
      comment.rows[0].viewer_id === viewerId ||
      comment.rows[0].content_owner_id === viewerId

    if (!canDelete) {
      return res.status(403).json({ error: 'Not authorized to delete this comment' })
    }

    await db.query('DELETE FROM comments WHERE id = $1', [id])
    res.json({ message: 'Comment deleted' })
  } catch (error: any) {
    console.error('Error deleting comment:', error)
    res.status(500).json({ error: error.message })
  }
})

export default router
