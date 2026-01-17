import express from 'express'
import { db } from '../services/database.js'
import { z } from 'zod'

const router = express.Router()

const VALID_REACTIONS = ['like', 'love', 'fire', 'clap', 'think', 'wow']

const createReactionSchema = z.object({
  content_id: z.string().uuid(),
  session_id: z.string().uuid().optional(),
  reaction_type: z.enum(['like', 'love', 'fire', 'clap', 'think', 'wow']),
  timestamp_seconds: z.number().optional(),
  viewer_name: z.string().max(100).optional(),
  anonymous_id: z.string().optional(),
})

// Get reactions for content
router.get('/content/:contentId', async (req, res) => {
  try {
    const { contentId } = req.params

    // Get reaction counts
    const countsResult = await db.query(
      `SELECT reaction_type, COUNT(*) as count
       FROM reactions 
       WHERE content_id = $1
       GROUP BY reaction_type`,
      [contentId]
    )

    // Get recent reactions with timestamps (for video timeline)
    const timelineResult = await db.query(
      `SELECT reaction_type, timestamp_seconds, viewer_name, created_at
       FROM reactions 
       WHERE content_id = $1 AND timestamp_seconds IS NOT NULL
       ORDER BY timestamp_seconds ASC`,
      [contentId]
    )

    // Get total count
    const totalResult = await db.query(
      `SELECT COUNT(*) as total FROM reactions WHERE content_id = $1`,
      [contentId]
    )

    // Build counts object
    const counts: Record<string, number> = {}
    for (const row of countsResult.rows) {
      counts[row.reaction_type] = parseInt(row.count)
    }

    res.json({
      counts,
      total: parseInt(totalResult.rows[0].total),
      timeline: timelineResult.rows,
    })
  } catch (error: any) {
    console.error('Error fetching reactions:', error)
    res.status(500).json({ error: error.message })
  }
})

// Get reaction counts for multiple content IDs
router.post('/counts', async (req, res) => {
  try {
    const { content_ids } = req.body

    if (!Array.isArray(content_ids) || content_ids.length === 0) {
      return res.json({})
    }

    const result = await db.query(
      `SELECT content_id, reaction_type, COUNT(*) as count
       FROM reactions 
       WHERE content_id = ANY($1)
       GROUP BY content_id, reaction_type`,
      [content_ids]
    )

    // Transform to a map of content_id -> { reaction_type: count }
    const counts: Record<string, Record<string, number>> = {}
    for (const row of result.rows) {
      if (!counts[row.content_id]) {
        counts[row.content_id] = {}
      }
      counts[row.content_id][row.reaction_type] = parseInt(row.count)
    }

    res.json(counts)
  } catch (error: any) {
    console.error('Error fetching reaction counts:', error)
    res.status(500).json({ error: error.message })
  }
})

// Add a reaction
router.post('/', async (req, res) => {
  try {
    const data = createReactionSchema.parse(req.body)

    // Get content tenant_id
    const contentResult = await db.query(
      'SELECT tenant_id, privacy_mode FROM content WHERE id = $1',
      [data.content_id]
    )

    if (contentResult.rows.length === 0) {
      return res.status(404).json({ error: 'Content not found' })
    }

    const { tenant_id, privacy_mode } = contentResult.rows[0]

    // Check if content allows reactions (not private)
    if (privacy_mode === 'private') {
      return res.status(403).json({ error: 'Reactions are disabled for this content' })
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

    // Check if user already reacted with same type (prevent spam)
    const existingReaction = await db.query(
      `SELECT id FROM reactions 
       WHERE content_id = $1 
         AND reaction_type = $2 
         AND (viewer_id = $3 OR anonymous_id = $4)
         AND (timestamp_seconds = $5 OR (timestamp_seconds IS NULL AND $5 IS NULL))`,
      [data.content_id, data.reaction_type, viewerId, data.anonymous_id, data.timestamp_seconds]
    )

    if (existingReaction.rows.length > 0) {
      // Remove existing reaction (toggle behavior)
      await db.query('DELETE FROM reactions WHERE id = $1', [existingReaction.rows[0].id])
      return res.json({ action: 'removed', reaction_type: data.reaction_type })
    }

    // Insert new reaction
    const result = await db.query(
      `INSERT INTO reactions (content_id, session_id, viewer_id, anonymous_id, viewer_name, reaction_type, timestamp_seconds, tenant_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [
        data.content_id,
        data.session_id || null,
        viewerId || null,
        data.anonymous_id || null,
        data.viewer_name || null,
        data.reaction_type,
        data.timestamp_seconds || null,
        tenant_id,
      ]
    )

    res.status(201).json({ action: 'added', reaction: result.rows[0] })
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Invalid input', details: error.errors })
    }
    console.error('Error adding reaction:', error)
    res.status(500).json({ error: error.message })
  }
})

// Remove a reaction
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

    // Check if user owns the reaction
    const reaction = await db.query(
      'SELECT * FROM reactions WHERE id = $1',
      [id]
    )

    if (reaction.rows.length === 0) {
      return res.status(404).json({ error: 'Reaction not found' })
    }

    // Only allow owner to delete (or if it was anonymous with matching anonymous_id)
    const canDelete = 
      reaction.rows[0].viewer_id === viewerId ||
      (reaction.rows[0].anonymous_id && !viewerId)

    if (!canDelete && viewerId) {
      return res.status(403).json({ error: 'Not authorized to remove this reaction' })
    }

    await db.query('DELETE FROM reactions WHERE id = $1', [id])
    res.json({ message: 'Reaction removed' })
  } catch (error: any) {
    console.error('Error removing reaction:', error)
    res.status(500).json({ error: error.message })
  }
})

export default router
