import express from 'express'
import { authenticateUser, AuthRequest } from '../middleware/auth.js'
import { analyticsService } from '../services/analyticsService.js'
import { sessionService } from '../services/sessionService.js'
import { z } from 'zod'

const router = express.Router()

const createSessionSchema = z.object({
  content_id: z.string().uuid(),
  anonymous_id: z.string().optional(),
  ip_hash: z.string().optional(),
})

// Create a new viewing session
router.post('/sessions', async (req, res) => {
  try {
    const data = createSessionSchema.parse(req.body)
    let viewerId: string | undefined

    // Get viewer ID if authenticated
    const authHeader = req.headers.authorization
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.substring(7)
      if (token.startsWith('local_')) {
        viewerId = token.replace('local_', '')
      }
    }

    const session = await sessionService.createSession({
      ...data,
      viewer_id: viewerId,
    })

    res.status(201).json(session)
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Invalid input', details: error.errors })
    }
    res.status(500).json({ error: error.message })
  }
})

// Track analytics events (batched)
router.post('/events', async (req, res) => {
  try {
    const { events } = req.body
    if (!Array.isArray(events)) {
      return res.status(400).json({ error: 'Events must be an array' })
    }

    await analyticsService.processEvents(events)
    res.json({ success: true })
  } catch (error: any) {
    res.status(500).json({ error: error.message })
  }
})

// Get analytics for content (owner only)
router.get('/content/:contentId', authenticateUser, async (req: AuthRequest, res) => {
  try {
    const { contentId } = req.params
    const analytics = await analyticsService.getContentAnalytics(
      contentId,
      req.user!.id
    )
    res.json(analytics)
  } catch (error: any) {
    res.status(500).json({ error: error.message })
  }
})

export default router
