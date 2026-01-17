import express from 'express'
import { authenticateUser, AuthRequest } from '../middleware/auth.js'
import { notificationService } from '../services/notificationService.js'

const router = express.Router()

// Get notifications for authenticated user
router.get('/', authenticateUser, async (req: AuthRequest, res) => {
  try {
    const limit = parseInt(req.query.limit as string) || 50
    const notifications = await notificationService.getNotifications(req.user!.id, limit)
    res.json(notifications)
  } catch (error: any) {
    res.status(500).json({ error: error.message })
  }
})

// Mark notification as read
router.patch('/:id/read', authenticateUser, async (req: AuthRequest, res) => {
  try {
    await notificationService.markAsRead(req.params.id, req.user!.id)
    res.json({ success: true })
  } catch (error: any) {
    res.status(500).json({ error: error.message })
  }
})

export default router
